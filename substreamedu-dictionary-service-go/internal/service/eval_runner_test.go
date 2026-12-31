package service

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/stretchr/testify/require"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/dto"
	"go.uber.org/zap"
)

// Failure taxonomy tags (Spec 129)
const (
	evalTagSchemaInvalid           = "schema_invalid"
	evalTagHallucinatedQuote       = "hallucinated_quote"
	evalTagIdiomLiteralTranslation = "idiom_literal_translation"
	evalTagContradictoryVerdict    = "contradictory_verdict"
	evalTagProviderTimeout         = "provider_timeout"
	evalTagInvariantMismatch       = "invariant_mismatch"
)

type translationEvalCase struct {
	ID                 string                `json:"id"`
	Category           string                `json:"category"`
	MockResponse       string                `json:"mock_response"`
	MustContainAny     []string              `json:"must_contain_any"`
	MustNotContain     []string              `json:"must_not_contain"`
	DefinitionPatterns []string              `json:"definition_patterns"`
	Request            dto.DictionaryRequest `json:"request"`
}

type sentenceEvalCase struct {
	ID                 string                      `json:"id"`
	Category           string                      `json:"category"`
	MockResponse       string                      `json:"mock_response"`
	Request            dto.EvaluateSentenceRequest `json:"request"`
	ExpectMissingWords []string                    `json:"expect_missing_words"`
	SimulateHTTPError  bool                        `json:"simulate_http_error"`
	ExpectIsCorrect    bool                        `json:"expect_is_correct"`
}

type lessonGroundingEvalCase struct {
	ExpectMaxDropped             *int                      `json:"expect_max_dropped,omitempty"`
	ExpectSnappedSec             *float64                  `json:"expect_snapped_sec,omitempty"`
	ID                           string                    `json:"id"`
	Category                     string                    `json:"category"`
	MockResponse                 string                    `json:"mock_response"`
	Request                      dto.GenerateLessonRequest `json:"request"`
	ExpectMinVocab               int                       `json:"expect_min_vocab"`
	ExpectMinDropped             int                       `json:"expect_min_dropped"`
	SimulateHTTPError            bool                      `json:"simulate_http_error"`
	ExpectPartial                bool                      `json:"expect_partial"`
	ExpectTeachingExampleGrammar bool                      `json:"expect_teaching_example_grammar"`
}

type evalCaseResult struct {
	ID               string   `json:"id"`
	Flow             string   `json:"flow"`
	Category         string   `json:"category"`
	Detail           string   `json:"detail,omitempty"`
	ProviderUsed     string   `json:"provider_used,omitempty"`
	ModelUsed        string   `json:"model_used,omitempty"`
	Tags             []string `json:"failure_tags,omitempty"`
	Attempts         []string `json:"attempts,omitempty"`
	LatencyMs        int64    `json:"latency_ms"`
	FallbackCount    int      `json:"fallback_count"`
	PromptTokens     int      `json:"prompt_tokens"`
	CompletionTokens int      `json:"completion_tokens"`
	Passed           bool     `json:"passed"`
	SchemaValid      bool     `json:"schema_valid"`
}

type evalFlowSummary struct {
	Flow            string  `json:"flow"`
	Total           int     `json:"total"`
	Passed          int     `json:"passed"`
	PassRate        float64 `json:"pass_rate"`
	SchemaValidRate float64 `json:"schema_valid_rate"`
	FallbackRate    float64 `json:"fallback_rate"`
	AvgTokens       float64 `json:"avg_tokens"`
	LatencyP50Ms    int64   `json:"latency_p50_ms"`
	LatencyP95Ms    int64   `json:"latency_p95_ms"`
}

type evalSuiteReport struct {
	Mode        string            `json:"mode"`
	Provider    string            `json:"provider,omitempty"`
	GeneratedAt string            `json:"generated_at"`
	Flows       []evalFlowSummary `json:"flows"`
	Results     []evalCaseResult  `json:"results"`
	TotalCases  int               `json:"total_cases"`
	PassedCases int               `json:"passed_cases"`
}

func loadEvalJSON[T any](t *testing.T, filename string) []T {
	t.Helper()
	path := filepath.Join("testdata", "evals", filename)
	raw, err := os.ReadFile(path)
	require.NoError(t, err, "failed reading eval fixture %s", path)
	var items []T
	require.NoError(t, json.Unmarshal(raw, &items), "failed parsing eval fixture %s", path)
	require.NotEmpty(t, items, "eval fixture %s must not be empty", path)
	return items
}

func newMockEvalAIService(t *testing.T, responseBody string, forceError bool) (*AIService, func()) {
	t.Helper()
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		if forceError {
			w.WriteHeader(http.StatusServiceUnavailable)
			_, _ = w.Write([]byte(`{"error":"simulated provider outage"}`))
			return
		}
		w.Header().Set("Content-Type", "application/json")
		resp := dto.DeepSeekResponse{
			Choices: []dto.DeepSeekChoice{
				{Message: dto.DeepSeekMessage{Role: "assistant", Content: responseBody}},
			},
			Usage: &dto.DeepSeekUsage{
				PromptTokens:     120,
				CompletionTokens: max(1, len(responseBody)/4),
				TotalTokens:      120 + max(1, len(responseBody)/4),
			},
		}
		_ = json.NewEncoder(w).Encode(resp)
	}))

	svc := NewAIService("test-deepseek-key", "", "", nil, zap.NewNop())
	svc.deepseekURL = srv.URL
	svc.groqURL = srv.URL
	svc.geminiURL = srv.URL
	svc.httpClient = srv.Client()
	return svc, srv.Close
}

func TestLearnerDefinitionEvalRejectsWeakAnswers(t *testing.T) {
	for _, tc := range loadEvalJSON[translationEvalCase](t, "translation_eval.json") {
		if tc.ID != "tr-13-countable-hair" {
			continue
		}
		for _, bad := range []string{
			`{"translation":"волосина","definition":"A single strand of hair that grows from the skin."}`,
			`{"translation":"волосина","definition":"A single thread.","chunks":["skin"]}`,
			`{"translation":"волосся","definition":"A single thin thread growing from the skin.","other_meanings":["волосина"]}`,
			`волосина`,
		} {
			passed, _, _, _ := evaluateTranslationOutput(tc, bad, nil)
			require.False(t, passed, bad)
		}
		return
	}
	t.Fatal("missing countable hair fixture")
}

func evaluateTranslationOutput(tc translationEvalCase, output string, err error) (bool, bool, []string, string) {
	if err != nil {
		return false, false, []string{evalTagProviderTimeout}, err.Error()
	}
	trimmed := strings.TrimSpace(output)
	if trimmed == "" {
		return false, false, []string{evalTagSchemaInvalid}, "empty translation output"
	}

	lower := strings.ToLower(trimmed)
	var tags []string
	var details []string

	// The legacy translation fixtures are plain text. For learner definitions,
	// score each field separately so alternatives cannot mask a wrong sense.
	if len(tc.DefinitionPatterns) > 0 {
		var answer dto.TranslationProdResponse
		if json.Unmarshal([]byte(trimmed), &answer) != nil || strings.TrimSpace(answer.Definition) == "" || strings.TrimSpace(answer.Translation) == "" {
			return false, false, []string{evalTagSchemaInvalid}, "expected translation and definition"
		}
		// The leading space lets a fixture match a whole word: " не " but not "мене".
		lower = " " + strings.ToLower(answer.Translation)
		definition := strings.ToLower(answer.Definition)
		term := regexp.QuoteMeta(strings.ToLower(tc.Request.HighlightedText))
		if regexp.MustCompile(`\b` + term + `\b`).MatchString(definition) {
			return false, true, []string{evalTagInvariantMismatch}, "definition repeats the highlighted term"
		}
		for _, pattern := range tc.DefinitionPatterns {
			if !regexp.MustCompile(pattern).MatchString(definition) {
				return false, true, []string{evalTagInvariantMismatch}, "definition missing " + pattern
			}
		}
	}

	for _, forbidden := range tc.MustNotContain {
		if strings.Contains(lower, strings.ToLower(forbidden)) {
			tags = append(tags, evalTagIdiomLiteralTranslation)
			details = append(details, fmt.Sprintf("contained forbidden literal %q", forbidden))
		}
	}

	if len(tc.MustContainAny) > 0 {
		matched := false
		for _, want := range tc.MustContainAny {
			if strings.Contains(lower, strings.ToLower(want)) {
				matched = true
				break
			}
		}
		if !matched {
			tags = append(tags, evalTagInvariantMismatch)
			details = append(details, fmt.Sprintf("missing expected semantic keyword among %v", tc.MustContainAny))
		}
	}

	return len(tags) == 0, true, tags, strings.Join(details, "; ")
}

func evaluateSentenceOutput(tc sentenceEvalCase, resp *dto.EvaluateSentenceResponse, err error) (bool, bool, []string, string) {
	if err != nil {
		return false, false, []string{evalTagProviderTimeout}, err.Error()
	}
	if resp == nil {
		return false, false, []string{evalTagSchemaInvalid}, "nil response"
	}

	var tags []string
	var details []string

	// Contradiction-proof invariant: if any check is unused/inaccurate or missing_words non-empty, is_correct must be false
	hasInaccurateOrUnused := len(resp.MissingWords) > 0
	for _, wc := range resp.WordChecks {
		if !wc.Used || !wc.Accurate {
			hasInaccurateOrUnused = true
		}
	}
	if resp.IsCorrect && hasInaccurateOrUnused {
		tags = append(tags, evalTagContradictoryVerdict)
		details = append(details, "is_correct=true contradicts missing/inaccurate word_checks")
	}

	if resp.IsCorrect != tc.ExpectIsCorrect {
		tags = append(tags, evalTagInvariantMismatch)
		details = append(details, fmt.Sprintf("is_correct=%v, want %v", resp.IsCorrect, tc.ExpectIsCorrect))
	}

	if len(tc.ExpectMissingWords) > 0 {
		gotSet := make(map[string]bool, len(resp.MissingWords))
		for _, m := range resp.MissingWords {
			gotSet[strings.ToLower(strings.TrimSpace(m))] = true
		}
		for _, want := range tc.ExpectMissingWords {
			if !gotSet[strings.ToLower(strings.TrimSpace(want))] {
				tags = append(tags, evalTagInvariantMismatch)
				details = append(details, fmt.Sprintf("missing_words %v lacks %q", resp.MissingWords, want))
			}
		}
	}

	return len(tags) == 0, true, tags, strings.Join(details, "; ")
}

func evaluateLessonOutput(tc lessonGroundingEvalCase, plan *dto.LessonPlan, err error) (bool, bool, []string, string) {
	if err != nil {
		return false, false, []string{evalTagProviderTimeout}, err.Error()
	}
	if plan == nil {
		return false, false, []string{evalTagSchemaInvalid}, "nil lesson plan"
	}

	var tags []string
	var details []string
	subs := tc.Request.Subtitles

	// Verify grounding invariant on every transcript_quote item
	for _, v := range plan.Vocabulary {
		if v.SourceType != dto.LessonSourceTranscriptQuote || v.CueRef == nil || v.CueRef.CueIndex < 0 || v.CueRef.CueIndex >= len(subs) {
			tags = append(tags, evalTagHallucinatedQuote)
			details = append(details, fmt.Sprintf("vocab %q missing valid cue_ref", v.Word))
			continue
		}
		if !cueMatchesPhrase(subs[v.CueRef.CueIndex].Text, v.Word) {
			tags = append(tags, evalTagHallucinatedQuote)
			details = append(details, fmt.Sprintf("vocab %q not present in cue %d", v.Word, v.CueRef.CueIndex))
		}
	}

	isPartial := plan.DraftStatus != nil && plan.DraftStatus.IsPartial
	if isPartial != tc.ExpectPartial {
		tags = append(tags, evalTagInvariantMismatch)
		details = append(details, fmt.Sprintf("is_partial=%v, want %v", isPartial, tc.ExpectPartial))
	}
	if len(plan.Vocabulary) < tc.ExpectMinVocab {
		tags = append(tags, evalTagInvariantMismatch)
		details = append(details, fmt.Sprintf("vocab count=%d < min %d", len(plan.Vocabulary), tc.ExpectMinVocab))
	}

	dropped := 0
	if plan.DraftStatus != nil {
		dropped = plan.DraftStatus.DroppedUnverified
	}
	if dropped < tc.ExpectMinDropped {
		tags = append(tags, evalTagHallucinatedQuote)
		details = append(details, fmt.Sprintf("dropped_unverified=%d < min %d", dropped, tc.ExpectMinDropped))
	}
	if tc.ExpectMaxDropped != nil && dropped > *tc.ExpectMaxDropped {
		tags = append(tags, evalTagInvariantMismatch)
		details = append(details, fmt.Sprintf("dropped_unverified=%d > max %d", dropped, *tc.ExpectMaxDropped))
	}
	if tc.ExpectSnappedSec != nil && len(plan.Vocabulary) > 0 {
		if plan.Vocabulary[0].TimestampSec != *tc.ExpectSnappedSec {
			tags = append(tags, evalTagInvariantMismatch)
			details = append(details, fmt.Sprintf("snapped timestamp=%.1f, want %.1f", plan.Vocabulary[0].TimestampSec, *tc.ExpectSnappedSec))
		}
	}
	if tc.ExpectTeachingExampleGrammar {
		foundTeaching := false
		for _, g := range plan.GrammarFocus {
			if g.SourceType == dto.LessonSourceTeachingExample && g.CueRef == nil {
				foundTeaching = true
				break
			}
		}
		if !foundTeaching {
			tags = append(tags, evalTagInvariantMismatch)
			details = append(details, "expected synthetic grammar example tagged as teaching_example with nil cue_ref")
		}
	}

	return len(tags) == 0, true, tags, strings.Join(details, "; ")
}

func summarizeFlow(flow string, results []evalCaseResult) evalFlowSummary {
	var latencies []int64
	passed := 0
	schemaValid := 0
	fallbacks := 0
	totalTokens := 0
	for _, r := range results {
		if r.Flow != flow {
			continue
		}
		latencies = append(latencies, r.LatencyMs)
		if r.Passed {
			passed++
		}
		if r.SchemaValid {
			schemaValid++
		}
		if r.FallbackCount > 0 {
			fallbacks++
		}
		totalTokens += r.PromptTokens + r.CompletionTokens
	}
	sort.Slice(latencies, func(i, j int) bool { return latencies[i] < latencies[j] })
	total := len(latencies)
	summary := evalFlowSummary{Flow: flow, Total: total, Passed: passed}
	if total > 0 {
		summary.PassRate = float64(passed) / float64(total)
		summary.SchemaValidRate = float64(schemaValid) / float64(total)
		summary.FallbackRate = float64(fallbacks) / float64(total)
		summary.AvgTokens = float64(totalTokens) / float64(total)
		summary.LatencyP50Ms = latencies[(total-1)*50/100]
		summary.LatencyP95Ms = latencies[(total-1)*95/100]
	}
	return summary
}

func TestLLMEvalOfflinePromptBudget(t *testing.T) {
	svc := NewAIService("test-key", "", "", nil, zap.NewNop())

	// Approximate token ceiling (chars/4) guards against accidental prompt bloat.
	const maxTranslationPromptChars = 8000
	const maxCEFRPromptChars = 2500

	trCases := loadEvalJSON[translationEvalCase](t, "translation_eval.json")
	for _, tc := range trCases {
		sysPrompt, userPrompt := svc.createTranslationPrompt(
			tc.Request.HighlightedText,
			tc.Request.LearningLanguage,
			tc.Request.FluentLanguage,
			tc.Request.Context,
			tc.Request.ExtendedContext,
			false,
		)
		totalChars := len(sysPrompt) + len(userPrompt)
		require.NotEmpty(t, sysPrompt, "case %s: system prompt must not be empty", tc.ID)
		require.NotEmpty(t, userPrompt, "case %s: user prompt must not be empty", tc.ID)
		require.LessOrEqual(t, totalChars, maxTranslationPromptChars,
			"case %s: translation prompt exceeded budget (%d > %d chars)", tc.ID, totalChars, maxTranslationPromptChars)
	}

	for _, level := range []string{"A1", "A2", "B1", "B2", "C1", "C2"} {
		p := svc.createCEFRLevelPrompt(level, "English", "daily habits")
		require.NotEmpty(t, p, "CEFR %s prompt must not be empty", level)
		require.LessOrEqual(t, len(p), maxCEFRPromptChars,
			"CEFR %s prompt exceeded budget (%d > %d chars)", level, len(p), maxCEFRPromptChars)
	}
}

func TestLLMEvalOffline(t *testing.T) {
	trCases := loadEvalJSON[translationEvalCase](t, "translation_eval.json")
	seCases := loadEvalJSON[sentenceEvalCase](t, "sentence_eval.json")
	lgCases := loadEvalJSON[lessonGroundingEvalCase](t, "lesson_grounding_eval.json")

	total := len(trCases) + len(seCases) + len(lgCases)
	require.GreaterOrEqual(t, total, 30, "Spec 129 requires >= 30 golden eval cases")

	results := make([]evalCaseResult, 0, total)

	for _, tc := range trCases {
		t.Run(tc.ID, func(t *testing.T) {
			svc, cleanup := newMockEvalAIService(t, tc.MockResponse, false)
			defer cleanup()

			ctx, sink := withLLMTelemetry(context.Background())
			start := time.Now()
			out, _, err := svc.TranslateWithContext(ctx, tc.Request)
			lat := time.Since(start).Milliseconds()
			meta := sink.Summary()

			passed, schemaOK, tags, detail := evaluateTranslationOutput(tc, out, err)
			results = append(results, evalCaseResult{
				ID: tc.ID, Flow: "translation", Category: tc.Category,
				ProviderUsed: meta.ProviderUsed, ModelUsed: meta.ModelUsed,
				FallbackCount: meta.FallbackCount, PromptTokens: meta.PromptTokens,
				CompletionTokens: meta.CompletionTokens, Attempts: meta.Attempts,
				Passed: passed, SchemaValid: schemaOK, LatencyMs: lat, Tags: tags, Detail: detail,
			})
			require.True(t, passed, "case %s failed (%v): %s", tc.ID, tags, detail)
			require.Equal(t, 0, meta.FallbackCount, "case %s should not trigger fallback on healthy mock", tc.ID)
		})
	}

	for _, tc := range seCases {
		t.Run(tc.ID, func(t *testing.T) {
			svc, cleanup := newMockEvalAIService(t, tc.MockResponse, tc.SimulateHTTPError)
			defer cleanup()

			ctx, sink := withLLMTelemetry(context.Background())
			start := time.Now()
			resp, err := svc.EvaluateSentence(ctx, tc.Request)
			lat := time.Since(start).Milliseconds()
			meta := sink.Summary()

			passed, schemaOK, tags, detail := evaluateSentenceOutput(tc, resp, err)
			results = append(results, evalCaseResult{
				ID: tc.ID, Flow: "sentence_eval", Category: tc.Category,
				ProviderUsed: meta.ProviderUsed, ModelUsed: meta.ModelUsed,
				FallbackCount: meta.FallbackCount, PromptTokens: meta.PromptTokens,
				CompletionTokens: meta.CompletionTokens, Attempts: meta.Attempts,
				Passed: passed, SchemaValid: schemaOK, LatencyMs: lat, Tags: tags, Detail: detail,
			})
			require.True(t, passed, "case %s failed (%v): %s", tc.ID, tags, detail)
		})
	}

	for _, tc := range lgCases {
		t.Run(tc.ID, func(t *testing.T) {
			svc, cleanup := newMockEvalAIService(t, tc.MockResponse, tc.SimulateHTTPError)
			defer cleanup()

			ctx, sink := withLLMTelemetry(context.Background())
			start := time.Now()
			plan, err := svc.GenerateLessonPlan(ctx, tc.Request)
			lat := time.Since(start).Milliseconds()
			meta := sink.Summary()

			passed, schemaOK, tags, detail := evaluateLessonOutput(tc, plan, err)
			results = append(results, evalCaseResult{
				ID: tc.ID, Flow: "lesson_grounding", Category: tc.Category,
				ProviderUsed: meta.ProviderUsed, ModelUsed: meta.ModelUsed,
				FallbackCount: meta.FallbackCount, PromptTokens: meta.PromptTokens,
				CompletionTokens: meta.CompletionTokens, Attempts: meta.Attempts,
				Passed: passed, SchemaValid: schemaOK, LatencyMs: lat, Tags: tags, Detail: detail,
			})
			require.True(t, passed, "case %s failed (%v): %s", tc.ID, tags, detail)
		})
	}

	if reportPath := os.Getenv("EVAL_REPORT_PATH"); reportPath != "" {
		writeEvalReport(t, reportPath, "offline", results)
	}
}

// parseEvalRuns returns EVAL_RUNS (default 1, capped at 32) for reliability/pass-rate measurement
// inspired by dabal/bllm's `bllm.tools.measure`.
func parseEvalRuns(t *testing.T) int {
	t.Helper()
	raw := strings.TrimSpace(os.Getenv("EVAL_RUNS"))
	if raw == "" {
		return 1
	}
	n, err := strconv.Atoi(raw)
	require.NoError(t, err, "EVAL_RUNS must be an integer")
	require.GreaterOrEqual(t, n, 1, "EVAL_RUNS must be >= 1")
	if n > 32 {
		n = 32
	}
	return n
}

// newOllamaEvalAIService wraps an OpenAI-compatible Ollama endpoint, rewriting the model field
// to OLLAMA_MODEL so live evals can run locally for free without modifying production code.
func newOllamaEvalAIService(t *testing.T, upstreamURL, model string) (*AIService, func()) {
	t.Helper()
	if strings.TrimSpace(upstreamURL) == "" {
		upstreamURL = "http://127.0.0.1:11434/v1/chat/completions"
	}
	if strings.TrimSpace(model) == "" {
		model = "qwen2.5:7b-instruct"
	}
	client := &http.Client{Timeout: 90 * time.Second}
	proxy := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		body, err := io.ReadAll(r.Body)
		if err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}
		var payload map[string]any
		if err := json.Unmarshal(body, &payload); err == nil {
			payload["model"] = model
			if rewritten, err := json.Marshal(payload); err == nil {
				body = rewritten
			}
		}
		req, err := http.NewRequestWithContext(r.Context(), http.MethodPost, upstreamURL, strings.NewReader(string(body)))
		if err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}
		req.Header.Set("Content-Type", "application/json")
		resp, err := client.Do(req)
		if err != nil {
			http.Error(w, err.Error(), http.StatusBadGateway)
			return
		}
		defer func() { _ = resp.Body.Close() }()
		for k, vals := range resp.Header {
			for _, v := range vals {
				w.Header().Add(k, v)
			}
		}
		w.WriteHeader(resp.StatusCode)
		_, _ = io.Copy(w, resp.Body)
	}))

	svc := NewAIService("ollama-local", "", "", nil, zap.NewNop())
	svc.deepseekURL = proxy.URL
	svc.httpClient = &http.Client{Timeout: 90 * time.Second}
	return svc, proxy.Close
}

func newLiveEvalAIService(t *testing.T) (*AIService, string, func()) {
	t.Helper()
	deepseekKey := os.Getenv("DEEPSEEK_API_KEY")
	groqKey := os.Getenv("GROQ_API_KEY")
	geminiKey := os.Getenv("GEMINI_API_KEY")

	providerFilter := strings.ToLower(strings.TrimSpace(os.Getenv("EVAL_PROVIDER")))
	switch providerFilter {
	case "":
		// Use all configured providers in default fallback order.
	case "ollama":
		svc, cleanup := newOllamaEvalAIService(t, os.Getenv("OLLAMA_BASE_URL"), os.Getenv("OLLAMA_MODEL"))
		return svc, "ollama", cleanup
	case "deepseek":
		groqKey, geminiKey = "", ""
		require.NotEmpty(t, deepseekKey, "DEEPSEEK_API_KEY must be set for EVAL_PROVIDER=deepseek")
	case "gemini":
		deepseekKey, groqKey = "", ""
		require.NotEmpty(t, geminiKey, "GEMINI_API_KEY must be set for EVAL_PROVIDER=gemini")
	case "groq":
		deepseekKey, geminiKey = "", ""
		require.NotEmpty(t, groqKey, "GROQ_API_KEY must be set for EVAL_PROVIDER=groq")
	default:
		t.Fatalf("unsupported EVAL_PROVIDER=%q (expected deepseek, gemini, groq, or ollama)", providerFilter)
	}

	require.True(t, deepseekKey != "" || groqKey != "" || geminiKey != "",
		"at least one of DEEPSEEK_API_KEY, GROQ_API_KEY, GEMINI_API_KEY must be set for EVAL_LIVE=true (or use EVAL_PROVIDER=ollama)")

	svc := NewAIService(deepseekKey, groqKey, geminiKey, nil, zap.NewNop())
	return svc, providerFilter, func() {}
}

func TestLLMEvalLive(t *testing.T) {
	if os.Getenv("EVAL_LIVE") != "true" {
		t.Skip("set EVAL_LIVE=true to run live LLM provider evaluations")
	}

	svc, providerFilter, cleanup := newLiveEvalAIService(t)
	defer cleanup()
	runs := parseEvalRuns(t)

	trCases := loadEvalJSON[translationEvalCase](t, "translation_eval.json")
	seCases := loadEvalJSON[sentenceEvalCase](t, "sentence_eval.json")
	lgCases := loadEvalJSON[lessonGroundingEvalCase](t, "lesson_grounding_eval.json")

	var results []evalCaseResult
	for run := 0; run < runs; run++ {
		for _, tc := range trCases {
			ctx, sink := withLLMTelemetry(context.Background())
			start := time.Now()
			out, _, err := svc.TranslateWithContext(ctx, tc.Request)
			meta := sink.Summary()
			passed, schemaOK, tags, detail := evaluateTranslationOutput(tc, out, err)
			results = append(results, evalCaseResult{
				ID: tc.ID, Flow: "translation", Category: tc.Category,
				ProviderUsed: meta.ProviderUsed, ModelUsed: meta.ModelUsed,
				FallbackCount: meta.FallbackCount, PromptTokens: meta.PromptTokens,
				CompletionTokens: meta.CompletionTokens, Attempts: meta.Attempts,
				Passed: passed, SchemaValid: schemaOK, LatencyMs: time.Since(start).Milliseconds(), Tags: tags, Detail: detail,
			})
		}
		for _, tc := range seCases {
			if tc.SimulateHTTPError || tc.Category == "fallback_malformed_json" || tc.Category == "contradiction_guard" {
				continue
			}
			ctx, sink := withLLMTelemetry(context.Background())
			start := time.Now()
			resp, err := svc.EvaluateSentence(ctx, tc.Request)
			meta := sink.Summary()
			passed, schemaOK, tags, detail := evaluateSentenceOutput(tc, resp, err)
			results = append(results, evalCaseResult{
				ID: tc.ID, Flow: "sentence_eval", Category: tc.Category,
				ProviderUsed: meta.ProviderUsed, ModelUsed: meta.ModelUsed,
				FallbackCount: meta.FallbackCount, PromptTokens: meta.PromptTokens,
				CompletionTokens: meta.CompletionTokens, Attempts: meta.Attempts,
				Passed: passed, SchemaValid: schemaOK, LatencyMs: time.Since(start).Milliseconds(), Tags: tags, Detail: detail,
			})
		}
		for _, tc := range lgCases {
			if tc.SimulateHTTPError || tc.Category == "fallback_malformed_json" || tc.Category == "hallucination_guard" || tc.Category == "timestamp_snap" || tc.Category == "source_separation" {
				continue
			}
			ctx, sink := withLLMTelemetry(context.Background())
			start := time.Now()
			plan, err := svc.GenerateLessonPlan(ctx, tc.Request)
			meta := sink.Summary()
			passed, schemaOK, tags, detail := evaluateLessonOutput(tc, plan, err)
			results = append(results, evalCaseResult{
				ID: tc.ID, Flow: "lesson_grounding", Category: tc.Category,
				ProviderUsed: meta.ProviderUsed, ModelUsed: meta.ModelUsed,
				FallbackCount: meta.FallbackCount, PromptTokens: meta.PromptTokens,
				CompletionTokens: meta.CompletionTokens, Attempts: meta.Attempts,
				Passed: passed, SchemaValid: schemaOK, LatencyMs: time.Since(start).Milliseconds(), Tags: tags, Detail: detail,
			})
		}
	}

	reportPath := os.Getenv("EVAL_REPORT_PATH")
	if reportPath == "" {
		reportPath = filepath.Join(t.TempDir(), "eval_report.json")
	}
	report := writeEvalReport(t, reportPath, "live", results)
	t.Logf("Live LLM eval complete (provider=%s, runs=%d): %d/%d passed (report: %s)", providerFilter, runs, report.PassedCases, report.TotalCases, reportPath)
}

func writeEvalReport(t *testing.T, reportPath, mode string, results []evalCaseResult) evalSuiteReport {
	t.Helper()
	passed := 0
	for _, r := range results {
		if r.Passed {
			passed++
		}
	}
	report := evalSuiteReport{
		Mode:        mode,
		Provider:    strings.ToLower(strings.TrimSpace(os.Getenv("EVAL_PROVIDER"))),
		GeneratedAt: time.Now().UTC().Format(time.RFC3339),
		TotalCases:  len(results),
		PassedCases: passed,
		Flows: []evalFlowSummary{
			summarizeFlow("translation", results),
			summarizeFlow("sentence_eval", results),
			summarizeFlow("lesson_grounding", results),
		},
		Results: results,
	}
	raw, err := json.MarshalIndent(report, "", "  ")
	require.NoError(t, err)
	require.NoError(t, os.WriteFile(reportPath, raw, 0o644))
	return report
}

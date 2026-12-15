package service

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"sort"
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
	ID              string                `json:"id"`
	Category        string                `json:"category"`
	Request         dto.DictionaryRequest `json:"request"`
	MockResponse    string                `json:"mock_response"`
	MustContainAny  []string              `json:"must_contain_any"`
	MustNotContain  []string              `json:"must_not_contain"`
}

type sentenceEvalCase struct {
	ID                 string                      `json:"id"`
	Category           string                      `json:"category"`
	Request            dto.EvaluateSentenceRequest `json:"request"`
	MockResponse       string                      `json:"mock_response"`
	SimulateHTTPError  bool                        `json:"simulate_http_error"`
	ExpectIsCorrect    bool                        `json:"expect_is_correct"`
	ExpectMissingWords []string                    `json:"expect_missing_words"`
}

type lessonGroundingEvalCase struct {
	ID                           string                    `json:"id"`
	Category                     string                    `json:"category"`
	Request                      dto.GenerateLessonRequest `json:"request"`
	MockResponse                 string                    `json:"mock_response"`
	SimulateHTTPError            bool                      `json:"simulate_http_error"`
	ExpectPartial                bool                      `json:"expect_partial"`
	ExpectMinVocab               int                       `json:"expect_min_vocab"`
	ExpectMinDropped             int                       `json:"expect_min_dropped"`
	ExpectMaxDropped             *int                      `json:"expect_max_dropped,omitempty"`
	ExpectSnappedSec             *float64                  `json:"expect_snapped_sec,omitempty"`
	ExpectTeachingExampleGrammar bool                      `json:"expect_teaching_example_grammar"`
}

type evalCaseResult struct {
	ID          string   `json:"id"`
	Flow        string   `json:"flow"`
	Category    string   `json:"category"`
	Passed      bool     `json:"passed"`
	SchemaValid bool     `json:"schema_valid"`
	LatencyMs   int64    `json:"latency_ms"`
	Tags        []string `json:"failure_tags,omitempty"`
	Detail      string   `json:"detail,omitempty"`
}

type evalFlowSummary struct {
	Flow              string  `json:"flow"`
	Total             int     `json:"total"`
	Passed            int     `json:"passed"`
	PassRate          float64 `json:"pass_rate"`
	SchemaValidRate   float64 `json:"schema_valid_rate"`
	LatencyP50Ms      int64   `json:"latency_p50_ms"`
	LatencyP95Ms      int64   `json:"latency_p95_ms"`
}

type evalSuiteReport struct {
	Mode        string            `json:"mode"`
	GeneratedAt string            `json:"generated_at"`
	TotalCases  int               `json:"total_cases"`
	PassedCases int               `json:"passed_cases"`
	Flows       []evalFlowSummary `json:"flows"`
	Results     []evalCaseResult  `json:"results"`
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
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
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
	}
	sort.Slice(latencies, func(i, j int) bool { return latencies[i] < latencies[j] })
	total := len(latencies)
	summary := evalFlowSummary{Flow: flow, Total: total, Passed: passed}
	if total > 0 {
		summary.PassRate = float64(passed) / float64(total)
		summary.SchemaValidRate = float64(schemaValid) / float64(total)
		summary.LatencyP50Ms = latencies[(total-1)*50/100]
		summary.LatencyP95Ms = latencies[(total-1)*95/100]
	}
	return summary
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

			start := time.Now()
			out, _, err := svc.TranslateWithContext(context.Background(), tc.Request)
			lat := time.Since(start).Milliseconds()

			passed, schemaOK, tags, detail := evaluateTranslationOutput(tc, out, err)
			results = append(results, evalCaseResult{
				ID: tc.ID, Flow: "translation", Category: tc.Category,
				Passed: passed, SchemaValid: schemaOK, LatencyMs: lat, Tags: tags, Detail: detail,
			})
			require.True(t, passed, "case %s failed (%v): %s", tc.ID, tags, detail)
		})
	}

	for _, tc := range seCases {
		t.Run(tc.ID, func(t *testing.T) {
			svc, cleanup := newMockEvalAIService(t, tc.MockResponse, tc.SimulateHTTPError)
			defer cleanup()

			start := time.Now()
			resp, err := svc.EvaluateSentence(context.Background(), tc.Request)
			lat := time.Since(start).Milliseconds()

			passed, schemaOK, tags, detail := evaluateSentenceOutput(tc, resp, err)
			results = append(results, evalCaseResult{
				ID: tc.ID, Flow: "sentence_eval", Category: tc.Category,
				Passed: passed, SchemaValid: schemaOK, LatencyMs: lat, Tags: tags, Detail: detail,
			})
			require.True(t, passed, "case %s failed (%v): %s", tc.ID, tags, detail)
		})
	}

	for _, tc := range lgCases {
		t.Run(tc.ID, func(t *testing.T) {
			svc, cleanup := newMockEvalAIService(t, tc.MockResponse, tc.SimulateHTTPError)
			defer cleanup()

			start := time.Now()
			plan, err := svc.GenerateLessonPlan(context.Background(), tc.Request)
			lat := time.Since(start).Milliseconds()

			passed, schemaOK, tags, detail := evaluateLessonOutput(tc, plan, err)
			results = append(results, evalCaseResult{
				ID: tc.ID, Flow: "lesson_grounding", Category: tc.Category,
				Passed: passed, SchemaValid: schemaOK, LatencyMs: lat, Tags: tags, Detail: detail,
			})
			require.True(t, passed, "case %s failed (%v): %s", tc.ID, tags, detail)
		})
	}

	if reportPath := os.Getenv("EVAL_REPORT_PATH"); reportPath != "" {
		writeEvalReport(t, reportPath, "offline", results)
	}
}

func TestLLMEvalLive(t *testing.T) {
	if os.Getenv("EVAL_LIVE") != "true" {
		t.Skip("set EVAL_LIVE=true to run live LLM provider evaluations")
	}

	deepseekKey := os.Getenv("DEEPSEEK_API_KEY")
	groqKey := os.Getenv("GROQ_API_KEY")
	geminiKey := os.Getenv("GEMINI_API_KEY")
	require.True(t, deepseekKey != "" || groqKey != "" || geminiKey != "",
		"at least one of DEEPSEEK_API_KEY, GROQ_API_KEY, GEMINI_API_KEY must be set for EVAL_LIVE=true")

	svc := NewAIService(deepseekKey, groqKey, geminiKey, nil, zap.NewNop())

	trCases := loadEvalJSON[translationEvalCase](t, "translation_eval.json")
	seCases := loadEvalJSON[sentenceEvalCase](t, "sentence_eval.json")
	lgCases := loadEvalJSON[lessonGroundingEvalCase](t, "lesson_grounding_eval.json")

	var results []evalCaseResult
	for _, tc := range trCases {
		start := time.Now()
		out, _, err := svc.TranslateWithContext(context.Background(), tc.Request)
		passed, schemaOK, tags, detail := evaluateTranslationOutput(tc, out, err)
		results = append(results, evalCaseResult{
			ID: tc.ID, Flow: "translation", Category: tc.Category,
			Passed: passed, SchemaValid: schemaOK, LatencyMs: time.Since(start).Milliseconds(), Tags: tags, Detail: detail,
		})
	}
	for _, tc := range seCases {
		if tc.SimulateHTTPError || tc.Category == "fallback_malformed_json" || tc.Category == "contradiction_guard" {
			continue
		}
		start := time.Now()
		resp, err := svc.EvaluateSentence(context.Background(), tc.Request)
		passed, schemaOK, tags, detail := evaluateSentenceOutput(tc, resp, err)
		results = append(results, evalCaseResult{
			ID: tc.ID, Flow: "sentence_eval", Category: tc.Category,
			Passed: passed, SchemaValid: schemaOK, LatencyMs: time.Since(start).Milliseconds(), Tags: tags, Detail: detail,
		})
	}
	for _, tc := range lgCases {
		if tc.SimulateHTTPError || tc.Category == "fallback_malformed_json" || tc.Category == "hallucination_guard" || tc.Category == "timestamp_snap" || tc.Category == "source_separation" {
			continue
		}
		start := time.Now()
		plan, err := svc.GenerateLessonPlan(context.Background(), tc.Request)
		passed, schemaOK, tags, detail := evaluateLessonOutput(tc, plan, err)
		results = append(results, evalCaseResult{
			ID: tc.ID, Flow: "lesson_grounding", Category: tc.Category,
			Passed: passed, SchemaValid: schemaOK, LatencyMs: time.Since(start).Milliseconds(), Tags: tags, Detail: detail,
		})
	}

	reportPath := os.Getenv("EVAL_REPORT_PATH")
	if reportPath == "" {
		reportPath = filepath.Join(t.TempDir(), "eval_report.json")
	}
	report := writeEvalReport(t, reportPath, "live", results)
	t.Logf("Live LLM eval complete: %d/%d passed (report: %s)", report.PassedCases, report.TotalCases, reportPath)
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

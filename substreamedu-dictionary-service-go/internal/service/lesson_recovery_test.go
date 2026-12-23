package service

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/stretchr/testify/require"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/dto"
	"go.uber.org/zap"
)

func TestLessonProviders(t *testing.T) {
	for _, name := range []string{"groq", "gemini"} {
		t.Run(name, func(t *testing.T) {
			srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				if name == "groq" {
					var req dto.DeepSeekRequest
					if json.NewDecoder(r.Body).Decode(&req) != nil || req.Model != "openai/gpt-oss-20b" || r.URL.Path != "/chat/completions" {
						w.WriteHeader(404)
						return
					}
					w.Write([]byte(`{"choices":[{"message":{"content":"OK"}}]}`))
				} else {
					if r.URL.Path != "/models/gemini-3.1-flash-lite:generateContent" {
						w.WriteHeader(404)
						return
					}
					w.Write([]byte(`{"candidates":[{"content":{"parts":[{"thought":true,"text":"skip"},{"text":"O"},{"text":"K"}]}}]}`))
				}
			}))
			defer srv.Close()
			ai := NewAIService("", "", "", nil, zap.NewNop())
			if name == "groq" {
				ai.groqKey = "test"
				ai.groqURL = srv.URL
			} else {
				ai.geminiKey = "test"
				ai.geminiURL = srv.URL
			}
			ai.httpClient = srv.Client()
			got, err := ai.callWithFallback(context.Background(), dto.DeepSeekRequest{Model: "deepseek-chat"})
			require.NoError(t, err)
			require.Equal(t, "OK", got)
		})
	}
}

func TestRepairOnlyMissingLessonSections(t *testing.T) {
	const partial = `{"title":"Trip","vocabulary":[{"word":"train","definition":"Rail transport"}],"summary":"Original"}`
	const repair = `{"title":"Replacement","vocabulary":[{"word":"bus","definition":"A vehicle"}],"comprehension_questions":[{"question":"Which vehicle was chosen?","options":["train","bus"],"correct_index":1,"explanation":"They said \"We chose the bus.\""}],"grammar_focus":[{"pattern":"Past simple","rule":"Completed action","example_from_video":"We chose the bus.","exercise_gap_fill":"We ___ the bus.","exercise_answer":"chose"}]}`
	for _, second := range []string{repair, "bad JSON", `{"comprehension_questions":[{"question":"What planet?","options":["Earth","Mars"],"correct_index":1}]}`} {
		calls := make(chan dto.DeepSeekRequest, 4)
		srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			var body dto.DeepSeekRequest
			json.NewDecoder(r.Body).Decode(&body)
			calls <- body
			response := partial
			if len(calls) > 1 {
				response = second
			}
			json.NewEncoder(w).Encode(dto.DeepSeekResponse{Choices: []dto.DeepSeekChoice{{Message: dto.DeepSeekMessage{Content: response}}}})
		}))
		ai := NewAIService("test", "", "", nil, zap.NewNop())
		ai.deepseekURL = srv.URL
		got, err := ai.GenerateLessonPlan(context.Background(), dto.GenerateLessonRequest{Title: "Trip", TargetLevel: "C1", Subtitles: []dto.SubtitleCueDTO{{Text: "The train was late and the station was closed."}, {Text: "We chose the bus."}}})
		srv.Close()
		require.NoError(t, err)
		require.Len(t, calls, 2)
		<-calls
		prompt := (<-calls).Messages[0].Content
		require.NotContains(t, prompt, `"vocabulary"`)
		require.Contains(t, prompt, "comprehension_questions")
		require.Equal(t, "Original", got.Summary)
		require.Equal(t, "train", got.Vocabulary[0].Word)
		require.Equal(t, second != repair, got.DraftStatus.IsPartial)
		if second == repair {
			require.Equal(t, 3, got.DraftStatus.GroundedQuoteCount)
		} else {
			require.Empty(t, got.ComprehensionQuestions)
		}
	}
}

// Opt in explicitly: two small paid requests, no learner or lesson data.
func TestLiveLessonProviders(t *testing.T) {
	if os.Getenv("LESSON_PROVIDER_SMOKE") != "true" {
		t.Skip("live providers disabled")
	}
	for _, provider := range []string{"GROQ", "GEMINI"} {
		t.Run(provider, func(t *testing.T) {
			key := os.Getenv(provider + "_API_KEY")
			if key == "" {
				t.Fatal("provider is not configured")
			}
			ai := NewAIService("", "", "", nil, zap.NewNop())
			if provider == "GROQ" {
				ai.groqKey = key
			} else {
				ai.geminiKey = key
			}
			ctx, cancel := context.WithTimeout(context.Background(), 9*time.Second)
			defer cancel()
			reply, err := ai.callWithFallback(ctx, dto.DeepSeekRequest{MaxTokens: 160, Messages: []dto.DeepSeekMessage{
				{Role: "system", Content: "Answer using only valid JSON."},
				{Role: "user", Content: `For the line "We considered the train but chose the bus", return the chosen vehicle as {"answer":"one word"}.`},
			}})
			if err != nil {
				t.Fatal(err)
			}
			var verdict struct{ Answer string }
			if json.Unmarshal([]byte(reply), &verdict) != nil || !strings.EqualFold(verdict.Answer, "bus") {
				t.Fatal("unexpected answer or JSON format")
			}
		})
	}
}

func TestLessonRecoveryStopsAtCompleteDraft(t *testing.T) {
	const complete = `{"title":"Trip","vocabulary":[{"word":"train","definition":"Rail transport"}],"comprehension_questions":[{"question":"What was late?","options":["train","bus"],"correct_index":0,"explanation":"They said \"The train was late.\""}],"grammar_focus":[{"pattern":"Past simple","rule":"Completed action","example_from_video":"We chose the bus.","exercise_gap_fill":"We ___ the bus.","exercise_answer":"chose"}]}`
	for _, level := range []string{"A2", "B1", "C1"} {
		t.Run(level, func(t *testing.T) {
			var calls atomic.Int32
			srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				calls.Add(1)
				var body dto.DeepSeekRequest
				if json.NewDecoder(r.Body).Decode(&body) != nil || len(body.Messages) < 2 || !strings.Contains(body.Messages[0].Content, lessonGuidance(level)) {
					w.WriteHeader(400)
					return
				}
				json.NewEncoder(w).Encode(dto.DeepSeekResponse{Choices: []dto.DeepSeekChoice{{Message: dto.DeepSeekMessage{Content: complete}}}})
			}))
			defer srv.Close()
			ai := NewAIService("test", "", "", nil, zap.NewNop())
			ai.deepseekURL = srv.URL
			got, err := ai.GenerateLessonPlan(context.Background(), dto.GenerateLessonRequest{TargetLevel: level, Subtitles: []dto.SubtitleCueDTO{{Text: "The train was late."}, {Text: "We chose the bus."}}})
			require.NoError(t, err)
			require.False(t, got.DraftStatus.IsPartial)
			require.Equal(t, "ai", got.DraftStatus.ProviderUsed)
			require.Equal(t, int32(1), calls.Load())
		})
	}
	require.NotEqual(t, lessonGuidance("A2"), lessonGuidance("B1"))
	require.NotEqual(t, lessonGuidance("B1"), lessonGuidance("C1"))
}

func TestLessonLineReferences(t *testing.T) {
	cues := []dto.SubtitleCueDTO{{Text: "The train was late.", Start: 1, End: 3}, {Text: "We chose the bus.", Start: 4, End: 6}, {Text: "We waited and waited."}}
	for _, tc := range []struct {
		line   int
		answer string
		valid  bool
	}{{2, "chose", true}, {1, "chose", false}, {2, "cho", false}, {3, "waited", false}, {0, "chose", false}, {5, "chose", false}} {
		raw := fmt.Sprintf(`{"grammar_focus":[{"line":%d,"pattern":"Past simple","rule":"Completed event","exercise_answer":%q}]}`, tc.line, tc.answer)
		var p dto.LessonPlan
		require.NoError(t, decodeVideoLesson([]byte(raw), &p, cues))
		GroundLessonPlan(&p, cues, "ai")
		if !tc.valid {
			require.Empty(t, p.GrammarFocus)
			continue
		}
		require.Len(t, p.GrammarFocus, 1)
		require.Equal(t, "We ___ the bus.", p.GrammarFocus[0].ExerciseGapFill)
		require.Equal(t, 4.0, p.GrammarFocus[0].CueRef.StartSec)
	}
}

func TestCompactLessonProviderShapes(t *testing.T) {
	var p dto.LessonPlan
	raw := []byte(`{"title":"Trip","speaking_prompts":[{"prompt":"Explain your choice."}],"grammar_focus":{"line":1,"pattern":"Past tense","rule":"Use chose for a past choice","exercise_answer":"chose"},"comprehension_questions":[{"line":1,"question":"What did they choose?","options":["bus","train"],"correct_index":0}]}`)
	require.NoError(t, decodeVideoLesson(raw, &p, []dto.SubtitleCueDTO{{Text: "We chose the bus."}}))
	require.Equal(t, "multiple-choice", p.ComprehensionQuestions[0].Type)
	require.Equal(t, "We ___ the bus.", p.GrammarFocus[0].ExerciseGapFill)
	require.Equal(t, []string{"Explain your choice."}, p.SpeakingPrompts)
}

func TestLessonProviderOrder(t *testing.T) {
	for _, denyGemini := range []bool{false, true} {
		calls := make(chan string, 6)
		srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			switch r.URL.Path {
			case "/deepseek/chat/completions":
				calls <- "deepseek"
				w.WriteHeader(http.StatusServiceUnavailable)
			case "/gemini/models/" + geminiChatModel + ":generateContent":
				calls <- "gemini"
				if denyGemini {
					w.WriteHeader(http.StatusTooManyRequests)
					return
				}
				w.Write([]byte(`{"candidates":[{"content":{"parts":[{"text":"fallback"}]}}]}`))
			case "/groq/chat/completions":
				calls <- "groq"
				w.Write([]byte(`{"choices":[{"message":{"content":"fallback"}}]}`))
			default:
				w.WriteHeader(http.StatusNotFound)
			}
		}))
		ai := NewAIService("test", "test", "test", nil, zap.NewNop())
		ai.httpClient = srv.Client()
		ai.deepseekURL = srv.URL + "/deepseek"
		ai.geminiURL = srv.URL + "/gemini"
		ai.groqURL = srv.URL + "/groq"
		reply, err := ai.callWithFallback(context.Background(), dto.DeepSeekRequest{Model: "deepseek-chat"})
		srv.Close()
		require.NoError(t, err)
		require.Equal(t, "fallback", reply)
		close(calls)
		var order []string
		for name := range calls {
			order = append(order, name)
		}
		expected := []string{"deepseek", "gemini"}
		if denyGemini {
			expected = append(expected, "groq")
		}
		require.Equal(t, expected, order)
	}
}

func TestRecoveryUsesDistinctSourceLines(t *testing.T) {
	cues := []dto.SubtitleCueDTO{{Text: "The train was late."}, {Text: "We chose the bus."}, {Text: "The driver smiled."}}
	const raw = `{"comprehension_questions":[{"question":"Which line explains the delay?","option_lines":[3,1,2],"correct_index":1,"explanation":"The train was late."},{"question":"Duplicate?","option_lines":[1,1],"correct_index":0}],"grammar_focus":[{"pattern":"Past simple","rule":"Past action","line":1,"exercise_answer":"The train was late"}]}`
	var p dto.LessonPlan
	require.NoError(t, decodeVideoLesson([]byte(raw), &p, cues))
	GroundLessonPlan(&p, cues, "ai")
	require.Empty(t, p.GrammarFocus)
	require.Len(t, p.ComprehensionQuestions, 1)
	require.Equal(t, []string{"The driver smiled.", "The train was late.", "We chose the bus."}, p.ComprehensionQuestions[0].Options)
	require.Equal(t, 0, p.ComprehensionQuestions[0].CueRef.CueIndex)
}

package service

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/stretchr/testify/require"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/dto"
	"go.uber.org/zap"
)

const lessonText = "The harbour was quiet that night. We decided to look after the ship.\nThe last train leaves at 10:30 from the old station."

func textLesson(t *testing.T, text, answer string) (*dto.LessonPlan, dto.DeepSeekRequest) {
	t.Helper()
	var sent dto.DeepSeekRequest
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var body dto.DeepSeekRequest
		_ = json.NewDecoder(r.Body).Decode(&body)
		if sent.Messages == nil {
			sent = body
		}
		_ = json.NewEncoder(w).Encode(dto.DeepSeekResponse{Choices: []dto.DeepSeekChoice{{Message: dto.DeepSeekMessage{Content: answer}}}})
	}))
	defer srv.Close()
	ai := NewAIService("test", "", "", nil, zap.NewNop())
	ai.deepseekURL = srv.URL
	plan, err := ai.GenerateLessonPlan(context.Background(), dto.GenerateLessonRequest{Title: "Ship", TargetLevel: "B1", Transcript: text})
	require.NoError(t, err)
	return plan, sent
}

func TestLessonFromTextKeepsWhatTheTextSupports(t *testing.T) {
	plan, sent := textLesson(t, lessonText, `{"title":"Ship","summary":"Read","speaking_prompts":["Talk"],"homework_idea":"Write",
"vocabulary":[{"word":"look after","definition":"take care of","cefr":"B1"},{"word":"submarine","definition":"a boat under water","cefr":"B1"}],
"comprehension_questions":[
{"question":"What did they decide to look after?","answer":"the ship","distractors":["the house","the garden"],"line":2,"explanation":"They chose it."},
{"question":"When does the last train leave?","answer":"at 10:30","distractors":["at noon","at midnight"],"line":3,"explanation":"The time is given."},
{"question":"Who sailed away?","answer":"the admiral","distractors":["the cook","the doctor"],"line":1,"explanation":"He left."}],
"grammar_focus":[{"pattern":"Past simple","rule":"A finished action","line":2,"exercise_answer":"decided"}]}`)

	require.Contains(t, sent.Messages[1].Content, "[2] We decided to look after the ship.\n[3] The last train")
	require.Len(t, plan.Vocabulary, 1, "a word that is not in the text is dropped")
	require.Equal(t, "look after", plan.Vocabulary[0].Word)
	require.Equal(t, "We decided to look after the ship.", plan.Vocabulary[0].Context)
	require.Nil(t, plan.Vocabulary[0].CueRef, "a text has no sound to listen to")
	require.Len(t, plan.ComprehensionQuestions, 2, "an answer that is not in the text is dropped")
	require.Equal(t, "We decided to look after the ship.", plan.ComprehensionQuestions[0].CueRef.Quote)
	require.Contains(t, plan.ComprehensionQuestions[1].CueRef.Quote, "10:30")
	require.Zero(t, plan.ComprehensionQuestions[1].CueRef.StartSec)
	require.Len(t, plan.GrammarFocus, 1)
	require.Equal(t, "We ___ to look after the ship.", plan.GrammarFocus[0].ExerciseGapFill)
	require.Equal(t, 2, plan.DraftStatus.DroppedUnverified)
	require.False(t, plan.DraftStatus.IsPartial)
}

func TestTextLines(t *testing.T) {
	require.Empty(t, textLines(" \n "))
	got := textLines("One. Two!  Three?\r\n\r\nFour")
	require.Equal(t, []dto.SubtitleCueDTO{{Text: "One."}, {Text: "Two!"}, {Text: "Three?"}, {Text: "Four"}}, got)
	many := textLines(strings.Repeat("Go on.\n", 200))
	require.Len(t, many, 67)
	require.Equal(t, "Go on. Go on. Go on.", many[0].Text)
	require.Equal(t, "Go on. Go on.", many[66].Text)
	require.Equal(t, []dto.SubtitleCueDTO{{Text: "We left early."}, {Text: "The train was late."}}, textLines("We left early.\u00a0The train was late."))

	// Lines are grouped over the whole text, as in the editor, and only then cut.
	long := textLines(strings.Repeat(strings.Repeat("a", 64)+". ", 120))
	require.Len(t, long, 38)
	for _, cue := range long {
		require.Len(t, cue.Text, 131)
	}
	body := textLines("My trip\n" + strings.Repeat("слово ", 1000))
	require.Len(t, body, 2, "a long paragraph without full stops is kept")
	require.Equal(t, "My trip", body[0].Text)
	require.InDelta(t, 4993, len([]rune(body[1].Text)), 1)
}

func TestLessonFromTextFailsWithoutAI(t *testing.T) {
	for name, answer := range map[string]http.HandlerFunc{
		"provider is down": func(w http.ResponseWriter, _ *http.Request) { w.WriteHeader(http.StatusInternalServerError) },
		"broken answer": func(w http.ResponseWriter, _ *http.Request) {
			_ = json.NewEncoder(w).Encode(dto.DeepSeekResponse{Choices: []dto.DeepSeekChoice{{Message: dto.DeepSeekMessage{Content: "sorry"}}}})
		},
		"empty lesson": func(w http.ResponseWriter, _ *http.Request) {
			_ = json.NewEncoder(w).Encode(dto.DeepSeekResponse{Choices: []dto.DeepSeekChoice{{Message: dto.DeepSeekMessage{Content: `{"title":"Ship"}`}}}})
		},
	} {
		t.Run(name, func(t *testing.T) {
			srv := httptest.NewServer(answer)
			defer srv.Close()
			ai := NewAIService("test", "", "", nil, zap.NewNop())
			ai.deepseekURL = srv.URL
			plan, err := ai.GenerateLessonPlan(t.Context(), dto.GenerateLessonRequest{Title: "Ship", TargetLevel: "B1", Transcript: lessonText})
			require.ErrorIs(t, err, ErrLessonUnavailable)
			require.Nil(t, plan)

			// A video still gets a lesson from its own lines.
			plan, err = ai.GenerateLessonPlan(t.Context(), dto.GenerateLessonRequest{Title: "Ship", TargetLevel: "B1",
				Subtitles: []dto.SubtitleCueDTO{{Text: "We decided to look after the ship.", End: 3}}})
			require.NoError(t, err)
			require.NotNil(t, plan)
		})
	}
}

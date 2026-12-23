package service

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/stretchr/testify/require"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/dto"
	"go.uber.org/zap"
)

const decision = "We considered the train but chose the bus."
const solved = `{"verdict":"unique","index":1,"quote":"We considered the train but chose the bus."}`

func decisionTask() dto.QuestionTask {
	key := 1
	return dto.QuestionTask{Action: "review", Subtitles: []dto.SubtitleCueDTO{{Text: decision, Start: 3, End: 6}}, Question: "Which transport did they choose?", Options: []string{"train", "bus"}, CorrectIndex: &key, Level: "B1", Focus: "hidden teacher hint"}
}

func TestQuestionReview(t *testing.T) {
	for _, tc := range []struct{ reply, status string }{
		{solved, "verified"},
		{`{"verdict":"unique","index":0,"quote":"We considered the train but chose the bus."}`, "mismatch"},
		{`{"verdict":"unique","index":1,"quote":"They flew to London."}`, "unsupported"},
		{`{"verdict":"ambiguous"}`, "ambiguous"},
		{`{"verdict":"unsupported"}`, "unsupported"},
		{`{"verdict":"unique","quote":"We considered the train but chose the bus."}`, ""},
		{`{"verdict":"ambiguous","verdict":"unique","index":1,"quote":"We considered the train but chose the bus."}`, ""},
		{`{"verdict":"unique","index":0,"Index":1,"quote":"We considered the train but chose the bus."}`, ""},
		{"not json", ""},
	} {
		ai, closeServer := newMockEvalAIService(t, tc.reply, false)
		got, err := ai.RunQuestionTask(context.Background(), decisionTask())
		closeServer()
		if tc.status == "" {
			require.Error(t, err)
			continue
		}
		require.NoError(t, err)
		require.Equal(t, tc.status, got.Status)
	}
}

func TestQuestionReplacement(t *testing.T) {
	const candidate = `{"question":"What did they consider first?","options":["bus","train"],"correct_index":1,"explanation":"They considered the train."}`
	requests := make(chan string, 3)
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		body, _ := io.ReadAll(r.Body)
		requests <- string(body)
		reply := candidate
		if len(requests) == 2 {
			reply = solved
		}
		json.NewEncoder(w).Encode(dto.DeepSeekResponse{Choices: []dto.DeepSeekChoice{{Message: dto.DeepSeekMessage{Content: reply}}}})
	}))
	defer srv.Close()
	ai := NewAIService("test", "", "", nil, zap.NewNop())
	ai.deepseekURL = srv.URL
	task := decisionTask()
	task.Action = "replace"
	got, err := ai.RunQuestionTask(context.Background(), task)
	require.NoError(t, err)
	require.NotNil(t, got.Replacement)
	require.Equal(t, decision, got.Replacement.CueRef.Quote)
	require.Len(t, requests, 2)
	<-requests
	prompt := <-requests
	for _, hidden := range []string{"correct_index", "hidden teacher hint", "They considered the train.", task.Question} {
		require.NotContains(t, prompt, hidden)
	}
	task.Exclude = []string{"WHAT DID THEY CONSIDER FIRST!"}
	_, err = ai.RunQuestionTask(context.Background(), task)
	require.Error(t, err)
}

func TestReasonReviewRejectsEchoEvenWhenSolverAgrees(t *testing.T) {
	task := decisionTask()
	task.Question = "Why did they say they had not thought about it?"
	task.Options = []string{"to change plans", "I hadn't really thought about"}
	task.Subtitles[0].Text = "I hadn't really thought about, um- Yes."
	ai, closeServer := newMockEvalAIService(t, `{"verdict":"unique","index":1,"quote":"I hadn't really thought about, um- Yes."}`, false)
	defer closeServer()
	got, err := ai.RunQuestionTask(context.Background(), task)
	require.NoError(t, err)
	require.Equal(t, "unsupported", got.Status)
}

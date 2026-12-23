package service

import (
	"context"
	"testing"

	"github.com/stretchr/testify/require"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/dto"
)

func TestPublishReview(t *testing.T) {
	task := decisionTask()
	req := dto.SaveLessonRequest{ReviewSource: task.Subtitles, Content: dto.LessonPlan{ComprehensionQuestions: []dto.LessonQuestion{{Question: task.Question, Options: task.Options, CorrectIndex: 1}}}}
	ai, closeServer := newMockEvalAIService(t, solved, false)
	defer closeServer()
	require.Empty(t, ai.CheckPublication(context.Background(), req))
	req.Content.ComprehensionQuestions[0].CorrectIndex = 0
	require.Equal(t, "mismatch", ai.CheckPublication(context.Background(), req).Status)
	req.ReviewSource = nil
	require.Equal(t, "source", ai.CheckPublication(context.Background(), req).Status)
	req.Content.ComprehensionQuestions = nil
	require.Empty(t, ai.CheckPublication(context.Background(), req))
}

func TestReviewKey(t *testing.T) {
	key := reviewKey(decisionTask())
	for _, change := range []func(*dto.QuestionTask){
		func(q *dto.QuestionTask) { q.Question += "?" },
		func(q *dto.QuestionTask) { q.Subtitles[0].Text += " No." },
		func(q *dto.QuestionTask) { q.Options[1] = "plane" },
		func(q *dto.QuestionTask) { *q.CorrectIndex = 0 },
	} {
		q := decisionTask()
		change(&q)
		require.NotEqual(t, key, reviewKey(q))
	}
}

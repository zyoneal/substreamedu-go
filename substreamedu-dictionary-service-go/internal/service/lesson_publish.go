package service

import (
	"context"
	"crypto/sha256"
	"encoding/json"
	"errors"
	"fmt"
	"time"

	"github.com/substreamedu/substreamedu-dictionary-service/internal/dto"
)

// Only the digest and a short-lived verdict enter Redis. The independent
// solver sees exactly these fields except the teacher's answer index.
func reviewKey(t dto.QuestionTask) string {
	b, _ := json.Marshal([]any{t.Subtitles, t.Question, t.Options, t.CorrectIndex})
	return fmt.Sprintf("lesson:review:v2:%x", sha256.Sum256(b))
}

type PublicationIssue struct {
	Number int    `json:"number"`
	Status string `json:"status"`
}

func (s *AIService) CheckPublication(ctx context.Context, req dto.SaveLessonRequest) PublicationIssue {
	for i, q := range req.Content.ComprehensionQuestions {
		if len(req.ReviewSource) == 0 || len(req.ReviewSource) > 90 {
			return PublicationIssue{i + 1, "source"}
		}
		task := dto.QuestionTask{Action: "review", Question: q.Question, Options: q.Options, CorrectIndex: &q.CorrectIndex, Subtitles: req.ReviewSource}
		if ctx.Err() != nil {
			return PublicationIssue{i + 1, "unavailable"}
		}
		if s.redis != nil && s.redis.WithTimeout(150*time.Millisecond).Get(ctx, reviewKey(task)).Val() == "verified" {
			continue
		}
		result, err := s.RunQuestionTask(ctx, task)
		if errors.Is(err, ErrInvalidQuestion) {
			return PublicationIssue{i + 1, "invalid"}
		}
		if err != nil || ctx.Err() != nil {
			return PublicationIssue{i + 1, "unavailable"}
		}
		if result.Status != "verified" {
			return PublicationIssue{i + 1, result.Status}
		}
	}
	return PublicationIssue{}
}

func (s *AIService) recordReview(ctx context.Context, task dto.QuestionTask, result *dto.QuestionResultDTO) {
	if s.redis == nil || task.Action != "review" {
		return
	}
	cacheCtx, cancel := context.WithTimeout(ctx, 150*time.Millisecond)
	defer cancel()
	if result.Status == "verified" {
		s.redis.WithTimeout(150*time.Millisecond).Set(cacheCtx, reviewKey(task), "verified", 15*time.Minute)
	} else {
		s.redis.WithTimeout(150*time.Millisecond).Del(cacheCtx, reviewKey(task))
	}
}

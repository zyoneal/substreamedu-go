package service

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/dto"
	"go.uber.org/zap"
)

func TestEvaluateSentence_MultiWordAIResponse(t *testing.T) {
	t.Run("approves natural sentence using both target words", func(t *testing.T) {
		var receivedPrompt string
		srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			var req dto.DeepSeekRequest
			require.NoError(t, json.NewDecoder(r.Body).Decode(&req))
			require.Len(t, req.Messages, 2)
			receivedPrompt = req.Messages[1].Content

			w.Header().Set("Content-Type", "application/json")
			resp := dto.DeepSeekResponse{
				Choices: []dto.DeepSeekChoice{
					{
						Message: dto.DeepSeekMessage{
							Role:    "assistant",
							Content: `{"is_correct":true,"status":"native","feedback":"Отличное естественное предложение с обоими словами!","improved_version":"By pure serendipity, I found a ceramic figurine at the flea market.","missing_words":[],"word_checks":[{"word":"figurine","used":true,"accurate":true},{"word":"serendipity","used":true,"accurate":true}]}`,
						},
					},
				},
			}
			require.NoError(t, json.NewEncoder(w).Encode(resp))
		}))
		defer srv.Close()

		svc := NewAIService("test-key", "", "", nil, zap.NewNop())
		svc.deepseekURL = srv.URL

		res, err := svc.EvaluateSentence(context.Background(), dto.EvaluateSentenceRequest{
			Words: []dto.EvaluateSentenceTargetWord{
				{Word: "figurine", Meaning: "small statue or model (фигурка)"},
				{Word: "serendipity", Meaning: "счастливая случайность"},
			},
			Sentence:         "By pure serendipity, I found a ceramic figurine at the flea market.",
			LearningLanguage: "en",
			FluentLanguage:   "ru",
		})

		require.NoError(t, err)
		require.NotNil(t, res)
		assert.True(t, res.IsCorrect)
		assert.Equal(t, "native", res.Status)
		assert.Empty(t, res.MissingWords)
		assert.Len(t, res.WordChecks, 2)
		assert.Contains(t, receivedPrompt, "figurine")
		assert.Contains(t, receivedPrompt, "serendipity")
		assert.Contains(t, receivedPrompt, "Russian")
		assert.Contains(t, receivedPrompt, "English")
	})

	t.Run("enforces is_correct=false when AI flags missing word despite contradictory boolean", func(t *testing.T) {
		srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
			w.Header().Set("Content-Type", "application/json")
			resp := dto.DeepSeekResponse{
				Choices: []dto.DeepSeekChoice{
					{
						Message: dto.DeepSeekMessage{
							Role:    "assistant",
							Content: "Here is the evaluation:\n```json\n{\"is_correct\":true,\"status\":\"natural\",\"feedback\":\"Не хватает второго слова serendipity.\",\"improved_version\":\"Finding that rare figurine was pure serendipity.\",\"word_checks\":[{\"word\":\"figurine\",\"used\":true,\"accurate\":true},{\"word\":\"serendipity\",\"used\":false,\"accurate\":false,\"note\":\"missing\"}]}\n```",
						},
					},
				},
			}
			require.NoError(t, json.NewEncoder(w).Encode(resp))
		}))
		defer srv.Close()

		svc := NewAIService("test-key", "", "", nil, zap.NewNop())
		svc.deepseekURL = srv.URL

		res, err := svc.EvaluateSentence(context.Background(), dto.EvaluateSentenceRequest{
			Words: []dto.EvaluateSentenceTargetWord{
				{Word: "figurine", Meaning: "фигурка"},
				{Word: "serendipity", Meaning: "счастливая случайность"},
			},
			Sentence:         "I bought a figurine yesterday.",
			LearningLanguage: "en",
			FluentLanguage:   "ru",
		})

		require.NoError(t, err)
		require.NotNil(t, res)
		assert.False(t, res.IsCorrect)
		assert.Equal(t, "incorrect", res.Status)
		assert.Equal(t, []string{"serendipity"}, res.MissingWords)
		assert.Equal(t, "Finding that rare figurine was pure serendipity.", res.ImprovedVersion)
	})

	t.Run("marks minor_issues as is_correct=false and preserves correction", func(t *testing.T) {
		srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
			w.Header().Set("Content-Type", "application/json")
			resp := dto.DeepSeekResponse{
				Choices: []dto.DeepSeekChoice{
					{
						Message: dto.DeepSeekMessage{
							Role:    "assistant",
							Content: `{"is_correct":true,"status":"minor_issues","feedback":"Нужен артикль a перед figurine.","improved_version":"He found a figurine by serendipity.","missing_words":[],"word_checks":[{"word":"figurine","used":true,"accurate":true},{"word":"serendipity","used":true,"accurate":true}]}`,
						},
					},
				},
			}
			require.NoError(t, json.NewEncoder(w).Encode(resp))
		}))
		defer srv.Close()

		svc := NewAIService("test-key", "", "", nil, zap.NewNop())
		svc.deepseekURL = srv.URL

		res, err := svc.EvaluateSentence(context.Background(), dto.EvaluateSentenceRequest{
			Words: []dto.EvaluateSentenceTargetWord{
				{Word: "figurine", Meaning: "фигурка"},
				{Word: "serendipity", Meaning: "счастливая случайность"},
			},
			Sentence:         "He found figurine by serendipity.",
			LearningLanguage: "en",
			FluentLanguage:   "ru",
		})

		require.NoError(t, err)
		require.NotNil(t, res)
		assert.False(t, res.IsCorrect)
		assert.Equal(t, "minor_issues", res.Status)
		assert.Equal(t, "He found a figurine by serendipity.", res.ImprovedVersion)
	})
}

func TestEvaluateSentence_Fallback(t *testing.T) {
	svc := NewAIService("", "", "", nil, zap.NewNop())

	t.Run("detects both words including regular inflections in fallback", func(t *testing.T) {
		res, err := svc.EvaluateSentence(context.Background(), dto.EvaluateSentenceRequest{
			Words: []dto.EvaluateSentenceTargetWord{
				{Word: "figurine", Meaning: "фигурка"},
				{Word: "carry", Meaning: "нести"},
			},
			Sentence:         "She carefully carried two glass figurines across the room.",
			LearningLanguage: "en",
		})

		require.NoError(t, err)
		assert.True(t, res.IsCorrect)
		assert.Equal(t, "natural", res.Status)
		assert.Empty(t, res.MissingWords)
		require.Len(t, res.WordChecks, 2)
		assert.True(t, res.WordChecks[0].Used)
		assert.True(t, res.WordChecks[1].Used)
	})

	t.Run("reports missing second word in fallback", func(t *testing.T) {
		res, err := svc.EvaluateSentence(context.Background(), dto.EvaluateSentenceRequest{
			Words: []dto.EvaluateSentenceTargetWord{
				{Word: "figurine", Meaning: "фигурка"},
				{Word: "serendipity", Meaning: "счастливая случайность"},
			},
			Sentence:         "I placed the wooden figurine on the shelf.",
			LearningLanguage: "en",
		})

		require.NoError(t, err)
		assert.False(t, res.IsCorrect)
		assert.Equal(t, "incorrect", res.Status)
		assert.Equal(t, []string{"serendipity"}, res.MissingWords)
		assert.Contains(t, res.Feedback, "serendipity")
	})

	t.Run("maintains legacy single-word request compatibility", func(t *testing.T) {
		res, err := svc.EvaluateSentence(context.Background(), dto.EvaluateSentenceRequest{
			Word:             "tenure",
			Meaning:          "permanent appointment",
			Sentence:         "She earned tenure after six years.",
			LearningLanguage: "en",
		})

		require.NoError(t, err)
		assert.True(t, res.IsCorrect)
		assert.Equal(t, "natural", res.Status)
		require.Len(t, res.WordChecks, 1)
		assert.Equal(t, "tenure", res.WordChecks[0].Word)
	})
}

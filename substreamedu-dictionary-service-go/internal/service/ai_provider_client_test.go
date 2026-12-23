package service

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/stretchr/testify/require"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/dto"
	"go.uber.org/zap"
)

func TestCallWithFallbackMeta_DeepSeekUsage(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{
			"choices": [{"message": {"role": "assistant", "content": "ok-deepseek"}}],
			"usage": {"prompt_tokens": 120, "completion_tokens": 35, "total_tokens": 155}
		}`))
	}))
	defer srv.Close()

	svc := NewAIService("ds-key", "groq-key", "gem-key", nil, zap.NewNop())
	svc.deepseekURL = srv.URL
	svc.httpClient = srv.Client()

	out, meta, err := svc.callWithFallbackMeta(context.Background(), dto.DeepSeekRequest{
		Messages:  []dto.DeepSeekMessage{{Role: "user", Content: "hi"}},
		MaxTokens: 64,
	})
	require.NoError(t, err)
	require.Equal(t, "ok-deepseek", out)
	require.Equal(t, "deepseek", meta.ProviderUsed)
	require.Equal(t, deepseekChatModel, meta.ModelUsed)
	require.Equal(t, 0, meta.FallbackCount)
	require.Equal(t, 120, meta.PromptTokens)
	require.Equal(t, 35, meta.CompletionTokens)
	require.Equal(t, []string{"deepseek:ok"}, meta.Attempts)
}

func TestCallWithFallbackMeta_DeepSeekErrorFallsBackToGeminiWithUsage(t *testing.T) {
	dsSrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusServiceUnavailable)
		_, _ = w.Write([]byte(`{"error":"overloaded"}`))
	}))
	defer dsSrv.Close()

	gemSrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{
			"candidates": [{"content": {"parts": [{"text": "ok-gemini"}]}}],
			"usageMetadata": {"promptTokenCount": 88, "candidatesTokenCount": 21}
		}`))
	}))
	defer gemSrv.Close()

	svc := NewAIService("ds-key", "", "gem-key", nil, zap.NewNop())
	svc.deepseekURL = dsSrv.URL
	svc.geminiURL = gemSrv.URL
	svc.httpClient = dsSrv.Client()

	out, meta, err := svc.callWithFallbackMeta(context.Background(), dto.DeepSeekRequest{
		Messages:  []dto.DeepSeekMessage{{Role: "user", Content: "translate"}},
		MaxTokens: 64,
	})
	require.NoError(t, err)
	require.Equal(t, "ok-gemini", out)
	require.Equal(t, "gemini", meta.ProviderUsed)
	require.Equal(t, geminiChatModel, meta.ModelUsed)
	require.Equal(t, 1, meta.FallbackCount)
	require.Equal(t, 88, meta.PromptTokens)
	require.Equal(t, 21, meta.CompletionTokens)
	require.Equal(t, []string{"deepseek:error", "gemini:ok"}, meta.Attempts)
}

func TestCallWithFallbackMeta_GroqMissingUsageDefaultsZero(t *testing.T) {
	groqSrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"choices": [{"message": {"role": "assistant", "content": "ok-groq"}}]}`))
	}))
	defer groqSrv.Close()

	svc := NewAIService("", "groq-key", "", nil, zap.NewNop())
	svc.groqURL = groqSrv.URL
	svc.httpClient = groqSrv.Client()

	out, meta, err := svc.callWithFallbackMeta(context.Background(), dto.DeepSeekRequest{
		Messages:  []dto.DeepSeekMessage{{Role: "user", Content: "classify"}},
		MaxTokens: 64,
	})
	require.NoError(t, err)
	require.Equal(t, "ok-groq", out)
	require.Equal(t, "groq", meta.ProviderUsed)
	require.Equal(t, groqChatModel, meta.ModelUsed)
	require.Equal(t, 0, meta.FallbackCount)
	require.Equal(t, 0, meta.PromptTokens)
	require.Equal(t, 0, meta.CompletionTokens)
	require.Equal(t, []string{"groq:ok"}, meta.Attempts)
}

package handler

import (
	"bytes"
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/require"
)

// OWASP LLM10 (Unbounded Consumption): verify oversized AI payloads are rejected before invoking LLM providers.
func TestDictionaryAIHandler_LLM10InputBounds(t *testing.T) {
	gin.SetMode(gin.TestMode)
	h := &DictionaryHandler{}

	t.Run("GenerateTextByLevel rejects oversized topic (>200 chars)", func(t *testing.T) {
		body := `{"language":"English","cefrLevel":"B1","topic":"` + strings.Repeat("a", 201) + `"}`
		w := httptest.NewRecorder()
		c, _ := gin.CreateTestContext(w)
		c.Request = httptest.NewRequestWithContext(context.Background(), http.MethodPost, "/dictionary/generate-text", bytes.NewBufferString(body))
		c.Request.Header.Set("Content-Type", "application/json")

		h.GenerateTextByLevel(c)
		require.Equal(t, http.StatusBadRequest, w.Code)
	})

	t.Run("EvaluateSentence rejects oversized sentence (>1000 chars)", func(t *testing.T) {
		body := `{"word":"run","sentence":"` + strings.Repeat("x", 1001) + `"}`
		w := httptest.NewRecorder()
		c, _ := gin.CreateTestContext(w)
		c.Request = httptest.NewRequestWithContext(context.Background(), http.MethodPost, "/dictionary/practice/evaluate-sentence", bytes.NewBufferString(body))
		c.Request.Header.Set("Content-Type", "application/json")

		h.EvaluateSentence(c)
		require.Equal(t, http.StatusBadRequest, w.Code)
	})

	t.Run("AnalyzeGrammar rejects oversized sentence (>1000 chars)", func(t *testing.T) {
		body := `{"sentence":"` + strings.Repeat("z", 1001) + `"}`
		w := httptest.NewRecorder()
		c, _ := gin.CreateTestContext(w)
		c.Request = httptest.NewRequestWithContext(context.Background(), http.MethodPost, "/dictionary/grammar/analyze", bytes.NewBufferString(body))
		c.Request.Header.Set("Content-Type", "application/json")

		h.AnalyzeGrammar(c)
		require.Equal(t, http.StatusBadRequest, w.Code)
	})
}

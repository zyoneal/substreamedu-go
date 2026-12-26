package handler

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/require"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/service"
	"go.uber.org/zap"
)

func TestGenerateLessonPlan_WithoutAIAsksToTryAgain(t *testing.T) {
	h := &DictionaryHandler{aiService: service.NewAIService("", "", "", nil, zap.NewNop())}
	r := gin.New()
	r.POST("/lessons/generate", h.GenerateLessonPlan)
	w := httptest.NewRecorder()
	r.ServeHTTP(w, httptest.NewRequestWithContext(t.Context(), http.MethodPost, "/lessons/generate",
		strings.NewReader(`{"title":"Ship","target_level":"B1","transcript":"We decided to look after the ship that night."}`)))
	// A 5xx would count against the whole service in the gateway.
	require.Equal(t, http.StatusFailedDependency, w.Code)
	require.Contains(t, w.Body.String(), "try again")
}

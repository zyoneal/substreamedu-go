package router

import (
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/assert"
	"github.com/substreamedu/substreamedu-media-service/internal/handler"
)

func TestClipExtractionRequiresSignIn(t *testing.T) {
	gin.SetMode(gin.TestMode)
	r := gin.New()
	r.Use(gin.Recovery())
	Setup(r, "/media-service", &handler.MediaHandler{}, &handler.AdminHandler{}, &handler.HealthHandler{}, "test-secret")

	w := httptest.NewRecorder()
	r.ServeHTTP(w, httptest.NewRequestWithContext(t.Context(), http.MethodGet, "/media-service/youtube/clip/dQw4w9WgXcQ?start=0&end=10", nil))
	assert.Equal(t, http.StatusUnauthorized, w.Code)
}

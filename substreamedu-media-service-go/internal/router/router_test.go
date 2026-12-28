package router

import (
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"
	"github.com/stretchr/testify/assert"
	"github.com/substreamedu/substreamedu-media-service/internal/handler"
	"github.com/substreamedu/substreamedu-media-service/internal/middleware"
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

func TestMediaStatsRequireAdmin(t *testing.T) {
	gin.SetMode(gin.TestMode)
	r := gin.New()
	Setup(r, "/media-service", &handler.MediaHandler{}, &handler.AdminHandler{}, &handler.HealthHandler{}, "test-secret")

	// The handler rejects the malformed ID, so 400 means that the role was accepted.
	for role, want := range map[string]int{
		"none": http.StatusUnauthorized, "": http.StatusForbidden, "USER": http.StatusForbidden,
		"ADMIN": http.StatusBadRequest, "SYSTEM_ADMIN": http.StatusBadRequest,
	} {
		req := httptest.NewRequestWithContext(t.Context(), http.MethodGet, "/media-service/subtitles/admin/users/not-a-uuid/media-stats", nil)
		if role != "none" {
			token, err := jwt.NewWithClaims(jwt.SigningMethodHS256, middleware.Claims{ID: uuid.NewString(), Role: role}).SignedString([]byte("test-secret"))
			assert.NoError(t, err)
			req.Header.Set("Authorization", "Bearer "+token)
		}
		w := httptest.NewRecorder()
		r.ServeHTTP(w, req)
		assert.Equal(t, want, w.Code, "role %q", role)
	}
}

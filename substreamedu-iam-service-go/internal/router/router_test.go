package router

import (
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/substreamedu/substreamedu-iam-service/internal/config"
	"github.com/substreamedu/substreamedu-iam-service/internal/handler"
	"github.com/substreamedu/substreamedu-iam-service/internal/service"
	"go.uber.org/zap"
)

func TestLogoutRequiresSignIn(t *testing.T) {
	jwtService := service.NewJWTService(&config.JWTConfig{SecretKey: "test-secret-key-at-least-32-chars!!", Expiration: time.Hour})
	authHandler := handler.NewAuthHandler(nil, nil, nil, zap.NewNop())
	engine := New(authHandler, nil, nil, handler.NewHealthHandler(nil), nil, nil, nil, jwtService, "", zap.NewNop()).Setup()

	w := httptest.NewRecorder()
	engine.ServeHTTP(w, httptest.NewRequestWithContext(t.Context(), http.MethodPost, "/auth-service/auth/logout", nil))
	if w.Code != http.StatusUnauthorized {
		t.Errorf("got %d, want %d", w.Code, http.StatusUnauthorized)
	}
}

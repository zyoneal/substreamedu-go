package handler

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/substreamedu/substreamedu-iam-service/internal/config"
	"github.com/substreamedu/substreamedu-iam-service/internal/middleware"
	"github.com/substreamedu/substreamedu-iam-service/internal/model"
	"github.com/substreamedu/substreamedu-iam-service/internal/service"
	"go.uber.org/zap"
)

type fakeRevoker struct {
	err       error
	expiresAt time.Time
	token     string
}

func (f *fakeRevoker) Revoke(_ context.Context, token string, expiresAt time.Time) error {
	f.token, f.expiresAt = token, expiresAt
	return f.err
}

func TestLogoutRevokesPresentedToken(t *testing.T) {
	gin.SetMode(gin.TestMode)
	jwtService := service.NewJWTService(&config.JWTConfig{SecretKey: "test-secret-key-at-least-32-chars!!", Expiration: time.Hour})
	token, err := jwtService.GenerateToken(model.NewUser("learner@example.com"))
	if err != nil {
		t.Fatal(err)
	}
	for _, tc := range []struct {
		err          error
		name, header string
		want         int
	}{
		{nil, "signed in", "Bearer " + token, http.StatusOK},
		{nil, "anonymous", "", http.StatusUnauthorized},
		{errors.New("redis down"), "storage failure", "Bearer " + token, http.StatusServiceUnavailable},
	} {
		t.Run(tc.name, func(t *testing.T) {
			revoker := &fakeRevoker{err: tc.err}
			r := gin.New()
			r.POST("/logout", middleware.AuthMiddleware(jwtService), NewAuthHandler(nil, nil, revoker, zap.NewNop()).Logout)
			req := httptest.NewRequestWithContext(t.Context(), http.MethodPost, "/logout", nil)
			req.Header.Set("Authorization", tc.header)
			w := httptest.NewRecorder()
			r.ServeHTTP(w, req)
			if w.Code != tc.want {
				t.Fatalf("got %d, want %d", w.Code, tc.want)
			}
			if tc.want == http.StatusOK {
				if left := time.Until(revoker.expiresAt); revoker.token != token || left <= 0 || left > time.Hour {
					t.Errorf("revoked wrong token or lifetime: %v", left)
				}
			}
		})
	}
}

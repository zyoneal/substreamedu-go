package service

import (
	"context"
	"errors"
	"net/http"
	"testing"

	"github.com/substreamedu/substreamedu-iam-service/internal/apperror"
	"github.com/substreamedu/substreamedu-iam-service/internal/config"
	"go.uber.org/zap"
	"google.golang.org/api/idtoken"
)

func TestVerifyTokenRequiresVerifiedEmail(t *testing.T) {
	for _, tc := range []struct {
		claim any
		name  string
		want  bool
	}{
		{true, "boolean true", true},
		{"true", "string true", true},
		{false, "boolean false", false},
		{"false", "string false", false},
		{nil, "missing", false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			s := NewGoogleAuthService(&config.GoogleConfig{ClientID: "client"}, zap.NewNop())
			s.validate = func(context.Context, string, string) (*idtoken.Payload, error) {
				claims := map[string]any{"email": "learner@example.com"}
				if tc.claim != nil {
					claims["email_verified"] = tc.claim
				}
				return &idtoken.Payload{Subject: "1", Claims: claims}, nil
			}
			info, err := s.VerifyToken(t.Context(), "token")
			if tc.want {
				if err != nil || info.Email != "learner@example.com" || !info.EmailVerified {
					t.Fatalf("got %+v, %v", info, err)
				}
				return
			}
			var appErr *apperror.AppError
			if info != nil || !errors.As(err, &appErr) || appErr.Code != http.StatusUnauthorized {
				t.Fatalf("got %+v, %v; want a 401 error", info, err)
			}
		})
	}
}

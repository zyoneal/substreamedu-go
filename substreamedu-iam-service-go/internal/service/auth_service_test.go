package service

import (
	"bytes"
	"context"
	"errors"
	"strings"
	"testing"

	"github.com/redis/go-redis/v9"
	"go.uber.org/zap"
	"go.uber.org/zap/zapcore"

	"github.com/substreamedu/substreamedu-iam-service/internal/apperror"
	"github.com/substreamedu/substreamedu-iam-service/internal/cache"
	"github.com/substreamedu/substreamedu-iam-service/internal/config"
)

// A mistyped code is usually one digit away from the real one, which stays
// valid for minutes, so neither may reach the logs.
func TestVerifyOTPDoesNotLogTheProvidedCode(t *testing.T) {
	var logs bytes.Buffer
	logger := zap.New(zapcore.NewCore(
		zapcore.NewJSONEncoder(zap.NewProductionEncoderConfig()), zapcore.AddSync(&logs), zap.DebugLevel))

	// Nothing listens here: the lookup misses and the code is rejected.
	rc := redis.NewClient(&redis.Options{Addr: "127.0.0.1:1", MaxRetries: -1})
	defer func() { _ = rc.Close() }()

	jwtService := NewJWTService(&config.JWTConfig{SecretKey: "unit-test-secret-key-0123456789abcdef"})
	auth := NewAuthService(nil, nil, jwtService, cache.NewOTPCache(rc), logger)

	const code = "482916"
	_, err := auth.VerifyOTPAndAuthenticate(context.Background(), "learner@example.com", " "+code+" ")
	if !errors.Is(err, apperror.ErrInvalidOTP) {
		t.Fatalf("expected ErrInvalidOTP, got %v", err)
	}

	if !strings.Contains(logs.String(), `"msg":"Verifying OTP request","email":"learner@example.com"`) {
		t.Fatalf("the attempt itself must stay traceable, got: %s", logs.String())
	}
	if strings.Contains(logs.String(), code) {
		t.Fatalf("the provided code leaked into the logs: %s", logs.String())
	}
}

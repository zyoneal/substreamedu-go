package middleware

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/assert"
	"go.uber.org/zap"
)

type fakeCounter struct {
	err    error
	counts map[string]int64
}

func (f *fakeCounter) Increment(_ context.Context, key string, _ time.Duration) (int64, error) {
	f.counts[key]++
	return f.counts[key], f.err
}

func callFrom(h gin.HandlerFunc, ip, user string) int {
	gin.SetMode(gin.TestMode)
	w := httptest.NewRecorder()
	c, _ := gin.CreateTestContext(w)
	c.Request = httptest.NewRequestWithContext(context.Background(), http.MethodPost, "/", nil)
	c.Request.RemoteAddr = ip + ":1234"
	if user != "" {
		c.Set("userID", user)
	}
	h(c)
	return w.Code
}

func TestGuestDailyQuota(t *testing.T) {
	quota := GuestDailyQuota(&fakeCounter{counts: map[string]int64{}}, 1, zap.NewNop())
	assert.Equal(t, 200, callFrom(quota, "203.0.113.1", ""))
	assert.Equal(t, 429, callFrom(quota, "203.0.113.1", ""))
	assert.Equal(t, 200, callFrom(quota, "203.0.113.2", ""), "other guests keep their quota")
	assert.Equal(t, 200, callFrom(quota, "203.0.113.1", "user-1"), "accounts are not guests")

	down := GuestDailyQuota(&fakeCounter{err: errors.New("down"), counts: map[string]int64{}}, 1, zap.NewNop())
	assert.Equal(t, 200, callFrom(down, "203.0.113.1", ""))
	assert.Equal(t, 200, callFrom(down, "203.0.113.1", ""))
}

func TestCallerRateLimitSeparatesAccountsOnOneAddress(t *testing.T) {
	limit := CallerRateLimit(NewRateLimiter(1, time.Minute))
	assert.Equal(t, 200, callFrom(limit, "203.0.113.1", "user-1"))
	assert.Equal(t, 200, callFrom(limit, "203.0.113.1", "user-2"))
	assert.Equal(t, 429, callFrom(limit, "203.0.113.1", "user-1"))
	assert.Equal(t, 200, callFrom(limit, "203.0.113.1", ""))
	assert.Equal(t, 429, callFrom(limit, "203.0.113.1", ""))
}

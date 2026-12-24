package middleware

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/redis/go-redis/v9"
	"github.com/substreamedu/substreamedu-gateway/internal/cache"
	"go.uber.org/zap"
)

// revokedKeys answers Redis lookups from memory.
type revokedKeys map[string]bool

func (revokedKeys) DialHook(next redis.DialHook) redis.DialHook { return next }

func (revokedKeys) ProcessPipelineHook(next redis.ProcessPipelineHook) redis.ProcessPipelineHook {
	return next
}

func (keys revokedKeys) ProcessHook(redis.ProcessHook) redis.ProcessHook {
	return func(_ context.Context, cmd redis.Cmder) error {
		get, ok := cmd.(*redis.StringCmd)
		if !ok || !keys[cmd.Args()[1].(string)] {
			cmd.SetErr(redis.Nil)
			return redis.Nil
		}
		get.SetVal("1")
		return nil
	}
}

func TestRevokedTokenIsRejected(t *testing.T) {
	rdb := redis.NewClient(&redis.Options{})
	defer rdb.Close()
	rdb.AddHook(revokedKeys{"jwt:revoked:" + tokenIdentifier("header.payload.sig"): true})
	h := TokenRevocation(cache.NewResponseCache(rdb), zap.NewNop())(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusOK)
	}))
	for _, tc := range []struct {
		name, header string
		want         int
	}{
		{"revoked", "Bearer header.payload.sig", http.StatusUnauthorized},
		{"revoked with another scheme spelling", "bearer header.payload.sig", http.StatusUnauthorized},
		{"active", "Bearer header.other.sig", http.StatusOK},
		{"anonymous", "", http.StatusOK},
	} {
		req := httptest.NewRequestWithContext(t.Context(), http.MethodGet, "/api/test", nil)
		req.Header.Set("Authorization", tc.header)
		w := httptest.NewRecorder()
		h.ServeHTTP(w, req)
		if w.Code != tc.want {
			t.Errorf("%s: got %d, want %d", tc.name, w.Code, tc.want)
		}
	}
}

func TestTokenIdentifierIgnoresSignatureSpelling(t *testing.T) {
	// The IAM test asserts the same digest of "header.payload".
	const want = "e3febc57f3bd48b48df14b271f9905ab2574222b615ae766aa9b606f383a4a93"
	for _, token := range []string{"header.payload.sig8", "header.payload.sig9"} {
		if got := tokenIdentifier(token); got != want {
			t.Errorf("tokenIdentifier(%q) = %q, want %q", token, got, want)
		}
	}
}

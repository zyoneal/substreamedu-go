package middleware

import (
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

func TestRateLimitSeparatesClientsBehindProxy(t *testing.T) {
	handler := RateLimit(NewRateLimiter(1, time.Minute))(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusOK)
	}))
	for _, tc := range []struct {
		name, remote, forwarded string
		want                    int
	}{
		{"first client", "172.18.0.5:4000", "203.0.113.1", http.StatusOK},
		{"second client is unaffected", "172.18.0.5:4001", "203.0.113.2", http.StatusOK},
		{"first client is limited", "172.18.0.5:4002", "203.0.113.1", http.StatusTooManyRequests},
		{"forged prefix does not help", "172.18.0.5:4003", "198.51.100.9, 203.0.113.1", http.StatusTooManyRequests},
		{"public peer uses its own address", "198.51.100.7:4004", "203.0.113.3", http.StatusOK},
		{"public peer cannot rotate the header", "198.51.100.7:4005", "203.0.113.4", http.StatusTooManyRequests},
	} {
		req := httptest.NewRequestWithContext(t.Context(), http.MethodGet, "/api/test", nil)
		req.RemoteAddr = tc.remote
		req.Header.Set("X-Forwarded-For", tc.forwarded)
		w := httptest.NewRecorder()
		handler.ServeHTTP(w, req)
		if w.Code != tc.want {
			t.Errorf("%s: got %d, want %d", tc.name, w.Code, tc.want)
		}
	}
}

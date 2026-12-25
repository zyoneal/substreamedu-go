package proxy

import (
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/substreamedu/substreamedu-gateway/internal/config"
	"go.uber.org/zap"
)

func TestProxyRewritesPathAndKeepsEncodedSlash(t *testing.T) {
	var got string
	backend := httptest.NewServer(http.HandlerFunc(func(_ http.ResponseWriter, r *http.Request) {
		got = r.URL.EscapedPath()
	}))
	defer backend.Close()

	h := NewProxyHandler([]config.RouteConfig{{
		ID: "dictionary", Path: []string{"/api/dictionary/**"}, ProxyTarget: backend.URL, StripPrefix: 1, PrefixPath: "/svc",
	}}, zap.NewNop())

	for path, want := range map[string]string{
		"/api/dictionary/resources":                    "/svc/dictionary/resources",
		"/api/dictionary/resources/a%20b/items":        "/svc/dictionary/resources/a%20b/items",
		"/api/dictionary/resources/AC%2FDC/items":      "/svc/dictionary/resources/AC%2FDC/items",
		"/api/dictionary/resources/100%25%3F%23/items": "/svc/dictionary/resources/100%25%3F%23/items",
		// The two forms disagree on the first segment, so the decoded one wins.
		"/api%2Fdictionary/resources": "/svc/dictionary/resources",
	} {
		got = ""
		h.ServeHTTP(httptest.NewRecorder(), httptest.NewRequestWithContext(t.Context(), http.MethodGet, path, nil))
		if got != want {
			t.Errorf("%s: backend got %q, want %q", path, got, want)
		}
	}
}

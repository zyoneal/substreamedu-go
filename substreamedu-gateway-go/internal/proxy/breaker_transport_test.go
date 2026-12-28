package proxy

import (
	"context"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/substreamedu/substreamedu-gateway/internal/config"
	"go.uber.org/zap"
)

func breakerProxy(target string) *ProxyHandler {
	return NewProxyHandler([]config.RouteConfig{{ID: "dictionary", Path: []string{"/**"}, ProxyTarget: target}}, zap.NewNop())
}

func call(h http.Handler, r *http.Request) int {
	w := httptest.NewRecorder()
	h.ServeHTTP(w, r)
	return w.Code
}

func TestErrorResponsesDoNotCloseTheService(t *testing.T) {
	backend := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/500":
			w.WriteHeader(http.StatusInternalServerError)
		case "/503":
			w.WriteHeader(http.StatusServiceUnavailable)
		case "/504":
			w.WriteHeader(http.StatusGatewayTimeout)
		}
	}))
	defer backend.Close()
	h := breakerProxy(backend.URL)

	for path, want := range map[string]int{"/500": 500, "/503": 503, "/504": 504} {
		for range 20 {
			assert.Equal(t, want, call(h, httptest.NewRequestWithContext(t.Context(), http.MethodGet, path, nil)))
		}
		assert.Equal(t, http.StatusOK, call(h, httptest.NewRequestWithContext(t.Context(), http.MethodGet, "/ok", nil)), "after %s", path)
	}
}

func TestClientFaultsDoNotCloseTheService(t *testing.T) {
	backend := httptest.NewServer(http.HandlerFunc(func(_ http.ResponseWriter, r *http.Request) {
		_, _ = io.Copy(io.Discard, r.Body)
	}))
	defer backend.Close()
	h := breakerProxy(backend.URL)

	gone, cancel := context.WithCancel(t.Context())
	cancel()
	for range 20 {
		assert.Equal(t, http.StatusBadGateway, call(h, httptest.NewRequestWithContext(gone, http.MethodGet, "/", nil)))
	}
	assert.Equal(t, StateClosed, h.breakers["dictionary"].State(), "aborted requests")

	for range 20 {
		r := httptest.NewRequestWithContext(t.Context(), http.MethodPost, "/", strings.NewReader(strings.Repeat("x", 1000)))
		r.Body = http.MaxBytesReader(httptest.NewRecorder(), r.Body, 10)
		assert.Equal(t, http.StatusBadGateway, call(h, r))
	}
	assert.Equal(t, StateClosed, h.breakers["dictionary"].State(), "oversized bodies")
	assert.Equal(t, http.StatusOK, call(h, httptest.NewRequestWithContext(t.Context(), http.MethodGet, "/ok", nil)))
}

func TestUnreachableBackendOpensBreaker(t *testing.T) {
	backend := httptest.NewServer(http.NotFoundHandler())
	h := breakerProxy(backend.URL)
	backend.Close()

	for range 5 {
		r := httptest.NewRequestWithContext(t.Context(), http.MethodPost, "/", strings.NewReader("body"))
		assert.Equal(t, http.StatusBadGateway, call(h, r))
	}
	assert.Equal(t, http.StatusServiceUnavailable, call(h, httptest.NewRequestWithContext(t.Context(), http.MethodGet, "/", nil)))
}

func TestDroppedConnectionOpensBreaker(t *testing.T) {
	backend := httptest.NewServer(http.HandlerFunc(func(http.ResponseWriter, *http.Request) {
		panic(http.ErrAbortHandler)
	}))
	defer backend.Close()
	h := breakerProxy(backend.URL)

	for range 5 {
		r := httptest.NewRequestWithContext(t.Context(), http.MethodPost, "/", strings.NewReader("body"))
		assert.Equal(t, http.StatusBadGateway, call(h, r))
	}
	assert.Equal(t, StateOpen, h.breakers["dictionary"].State())
}

// slowBody delivers its last byte after the given delay.
type slowBody struct {
	io.Reader
	delay time.Duration
}

func (b *slowBody) Read(p []byte) (int, error) {
	n, err := b.Reader.Read(p)
	if errors.Is(err, io.EOF) {
		time.Sleep(b.delay)
	}
	return n, err
}

func TestSlowUploadDoesNotCloseTheService(t *testing.T) {
	backend := httptest.NewUnstartedServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		body, _ := io.ReadAll(r.Body)
		_, _ = w.Write(body)
	}))
	backend.Config.ReadTimeout = 100 * time.Millisecond
	backend.Config.WriteTimeout = 100 * time.Millisecond
	backend.Start()
	defer backend.Close()
	h := breakerProxy(backend.URL)

	for range 5 {
		r := httptest.NewRequestWithContext(t.Context(), http.MethodPost, "/", &slowBody{strings.NewReader("body"), 150 * time.Millisecond})
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		assert.Equal(t, http.StatusOK, w.Code)
		assert.Equal(t, "body", w.Body.String())
	}
	assert.Equal(t, StateClosed, h.breakers["dictionary"].State())
}

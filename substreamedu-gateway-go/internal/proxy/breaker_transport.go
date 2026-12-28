// Package proxy forwards requests to the backend services.
package proxy

import (
	"context"
	"errors"
	"io"
	"net/http"
	"sync/atomic"
)

// breakerTransport opens the breaker only when a backend cannot be reached.
// Any response, even a 5xx, proves that the backend is alive. Counting statuses
// would let one failing route, such as a slow AI call, close the whole service.
type breakerTransport struct {
	base    http.RoundTripper
	breaker *CircuitBreaker
}

func (t *breakerTransport) RoundTrip(r *http.Request) (*http.Response, error) {
	var body *clientBody
	if r.Body != nil {
		body = &clientBody{ReadCloser: r.Body}
		r = r.WithContext(r.Context())
		r.Body = body
	}
	resp, err := t.base.RoundTrip(r)
	switch {
	case err == nil:
		t.breaker.Success()
	case errors.Is(r.Context().Err(), context.Canceled), body != nil && body.failed.Load():
		// The client left or sent a bad body. This says nothing about the backend.
	default:
		t.breaker.Failure()
	}
	return resp, err
}

// clientBody remembers that reading the request from the client failed.
type clientBody struct {
	io.ReadCloser
	failed atomic.Bool
}

func (b *clientBody) Read(p []byte) (int, error) {
	n, err := b.ReadCloser.Read(p)
	// The transport closes the body itself when the backend fails.
	if err != nil && !errors.Is(err, io.EOF) && !errors.Is(err, http.ErrBodyReadAfterClose) {
		b.failed.Store(true)
	}
	return n, err
}

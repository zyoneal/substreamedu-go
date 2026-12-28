// Package proxy forwards requests to the backend services.
package proxy

import (
	"bytes"
	"context"
	"errors"
	"io"
	"net/http"
)

// breakerTransport opens the breaker only when a backend cannot be reached.
// Any response, even a 5xx, proves that the backend is alive. Counting statuses
// would let one failing route, such as a slow AI call, close the whole service.
type breakerTransport struct {
	base    http.RoundTripper
	breaker *CircuitBreaker
}

func (t *breakerTransport) RoundTrip(r *http.Request) (*http.Response, error) {
	if r.Body != nil {
		// A body that arrives slowly must not use up the deadline of the backend,
		// so it is read in full first. MaxBodySize limits it before the proxy.
		body, err := io.ReadAll(r.Body)
		if err = errors.Join(err, r.Body.Close()); err != nil {
			return nil, err
		}
		r = r.WithContext(r.Context())
		r.Body = io.NopCloser(bytes.NewReader(body))
		r.ContentLength = int64(len(body))
		r.TransferEncoding = nil
	}
	resp, err := t.base.RoundTrip(r)
	if err == nil {
		t.breaker.Success()
	} else if !errors.Is(r.Context().Err(), context.Canceled) { // The client has not left.
		t.breaker.Failure()
	}
	return resp, err
}

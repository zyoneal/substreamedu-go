package middleware

import (
	"bytes"
	"io"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestUniformBodyLimit(t *testing.T) {
	const path = "/api/dictionary/practice/voice-evaluate"
	for _, tc := range []struct {
		path       string
		size, want int
	}{
		{path, 1 << 20, 200}, {path, (1 << 20) + 1, 413}, {path + "-other", (1 << 20) + 1, 413},
	} {
		rec := httptest.NewRecorder()
		req := httptest.NewRequestWithContext(t.Context(), "POST", tc.path, bytes.NewReader(make([]byte, tc.size)))
		MaxBodySize(1<<20)(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if _, err := io.Copy(io.Discard, r.Body); err != nil {
				w.WriteHeader(413)
			}
		})).ServeHTTP(rec, req)
		if rec.Code != tc.want {
			t.Errorf("%s: got %d want %d", tc.path, rec.Code, tc.want)
		}
	}
}

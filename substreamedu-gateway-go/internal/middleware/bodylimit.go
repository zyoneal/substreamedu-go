package middleware

import "net/http"

func MaxBodySize(maxBytes int64) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			limit := maxBytes
			if r.Method == http.MethodPost && r.URL.Path == "/api/dictionary/practice/voice-evaluate" {
				limit = (2 << 20) + (64 << 10) // Audio and bounded multipart fields.
				if r.ContentLength > limit {
					http.Error(w, "Audio upload too large", http.StatusRequestEntityTooLarge)
					return
				}
			}
			r.Body = http.MaxBytesReader(w, r.Body, limit)
			next.ServeHTTP(w, r)
		})
	}
}

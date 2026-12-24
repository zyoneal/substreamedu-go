package middleware

import (
	"crypto/sha256"
	"encoding/hex"
	"net/http"
	"strings"

	"github.com/substreamedu/substreamedu-gateway/internal/cache"
	"go.uber.org/zap"
)

func TokenRevocation(respCache *cache.ResponseCache, logger *zap.Logger) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			authHeader := r.Header.Get("Authorization")
			// Services differ in how strictly they check the scheme, so every
			// header long enough to carry a token is looked up.
			if len(authHeader) > len("Bearer ") {
				tokenStr := authHeader[len("Bearer "):]
				if respCache != nil {
					if respCache.IsTokenBlacklisted(r.Context(), tokenIdentifier(tokenStr)) {
						logger.Warn("Blocked access attempt using revoked JWT token",
							zap.String("client_ip", r.RemoteAddr),
							zap.String("path", r.URL.Path),
						)
						http.Error(w, `{"error":"Token has been revoked"}`, http.StatusUnauthorized)
						return
					}
				}
			}

			next.ServeHTTP(w, r)
		})
	}
}

// tokenIdentifier must match revokedTokenKey in the IAM service. The signature
// is left out because base64 allows several spellings of the same bytes.
func tokenIdentifier(token string) string {
	if i := strings.LastIndexByte(token, '.'); i >= 0 {
		token = token[:i]
	}
	sum := sha256.Sum256([]byte(token))
	return hex.EncodeToString(sum[:])
}

package cache

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"strings"
	"time"

	"github.com/redis/go-redis/v9"
)

// RevokedTokens stores signed-out JWTs where the gateway looks them up.
type RevokedTokens struct {
	rc *redis.Client
}

// NewRevokedTokens returns a store backed by the given Redis client.
func NewRevokedTokens(redisClient *redis.Client) *RevokedTokens {
	return &RevokedTokens{rc: redisClient}
}

// Revoke blocks the token until it would have expired on its own.
func (r *RevokedTokens) Revoke(ctx context.Context, token string, expiresAt time.Time) error {
	ttl := time.Until(expiresAt)
	if ttl <= 0 {
		return nil
	}
	return r.rc.Set(ctx, revokedTokenKey(token), "1", ttl).Err()
}

// revokedTokenKey must match tokenIdentifier in the gateway. It hashes the
// signed part only: base64 lets one signature be written in several ways, so a
// key built from the signature could be sidestepped.
func revokedTokenKey(token string) string {
	if i := strings.LastIndexByte(token, '.'); i >= 0 {
		token = token[:i]
	}
	sum := sha256.Sum256([]byte(token))
	return "jwt:revoked:" + hex.EncodeToString(sum[:])
}

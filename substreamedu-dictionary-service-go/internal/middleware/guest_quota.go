// Package middleware holds the HTTP middleware of the dictionary service.
package middleware

import (
	"context"
	"net/http"
	"strconv"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/redis/go-redis/v9"
	"go.uber.org/zap"
)

// QuotaCounter increments a counter that disappears after ttl.
type QuotaCounter interface {
	Increment(ctx context.Context, key string, ttl time.Duration) (int64, error)
}

// RedisQuotaCounter shares quota counters between service replicas.
type RedisQuotaCounter struct {
	rdb *redis.Client
}

// NewRedisQuotaCounter returns a counter backed by the given Redis client.
func NewRedisQuotaCounter(rdb *redis.Client) *RedisQuotaCounter {
	return &RedisQuotaCounter{rdb: rdb}
}

// Increment adds one to key, restarts its ttl and returns the new count.
func (q *RedisQuotaCounter) Increment(ctx context.Context, key string, ttl time.Duration) (int64, error) {
	pipe := q.rdb.TxPipeline()
	count := pipe.Incr(ctx, key)
	pipe.Expire(ctx, key, ttl)
	if _, err := pipe.Exec(ctx); err != nil {
		return 0, err
	}
	return count.Val(), nil
}

// GuestDailyQuota caps AI requests per IP per UTC day for visitors without an
// account. A limit of zero or less disables it. If the counter is unavailable
// the request passes, and the per-minute limiter still applies.
func GuestDailyQuota(counter QuotaCounter, limit int64, logger *zap.Logger) gin.HandlerFunc {
	return func(c *gin.Context) {
		if limit <= 0 || c.GetString("userID") != "" {
			c.Next()
			return
		}
		now := time.Now().UTC()
		key := "quota:guest-ai:" + now.Format(time.DateOnly) + ":" + c.ClientIP()
		count, err := counter.Increment(c.Request.Context(), key, 24*time.Hour)
		if err != nil {
			logger.Warn("Guest AI quota unavailable", zap.Error(err))
			c.Next()
			return
		}
		if count > limit {
			midnight := now.Truncate(24 * time.Hour).Add(24 * time.Hour)
			c.Header("Retry-After", strconv.Itoa(int(midnight.Sub(now).Seconds())+1))
			c.AbortWithStatusJSON(http.StatusTooManyRequests, gin.H{
				"success": false,
				"code":    "guest_quota_exceeded",
				"message": "Daily guest limit reached. Sign in to continue.",
			})
			return
		}
		c.Next()
	}
}

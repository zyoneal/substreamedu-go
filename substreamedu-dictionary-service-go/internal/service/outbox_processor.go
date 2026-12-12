package service

import (
	"context"
	"time"

	"github.com/google/uuid"
	"github.com/segmentio/kafka-go"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/model"
	"go.uber.org/zap"
)

const (
	defaultOutboxPollInterval   = 1 * time.Second
	defaultOutboxBatchSize      = 100
	defaultOutboxLeaseDuration  = 60 * time.Second
	defaultOutboxPublishTimeout = 5 * time.Second
	defaultOutboxMaxRetries     = 10
	defaultOutboxBaseRetryDelay = 5 * time.Second
	defaultOutboxMaxRetryDelay  = 10 * time.Minute
)

// OutboxStore defines the persistence seam required by OutboxProcessor.
type OutboxStore interface {
	ClaimPending(ctx context.Context, limit int, leaseDuration time.Duration) ([]model.OutboxEvent, error)
	MarkProcessed(ctx context.Context, id uuid.UUID) error
	ScheduleRetry(ctx context.Context, id uuid.UUID, retryCount int, nextRetryAt time.Time, reason string) error
	MarkDeadLetter(ctx context.Context, id uuid.UUID, reason string) error
	DeleteProcessedBefore(ctx context.Context, before time.Time) (int64, error)
}

// MessageWriter defines the broker publish seam (satisfied by *kafka.Writer).
type MessageWriter interface {
	WriteMessages(ctx context.Context, msgs ...kafka.Message) error
}

type OutboxProcessor struct {
	repo           OutboxStore
	writer         MessageWriter
	logger         *zap.Logger
	pollInterval   time.Duration
	batchSize      int
	leaseDuration  time.Duration
	publishTimeout time.Duration
	maxRetries     int
	baseRetryDelay time.Duration
	maxRetryDelay  time.Duration
	now            func() time.Time
}

// NewOutboxProcessor creates a background outbox dispatcher with default lease and exponential backoff settings.
func NewOutboxProcessor(repo OutboxStore, writer MessageWriter, logger *zap.Logger) *OutboxProcessor {
	return &OutboxProcessor{
		repo:           repo,
		writer:         writer,
		logger:         logger,
		pollInterval:   defaultOutboxPollInterval,
		batchSize:      defaultOutboxBatchSize,
		leaseDuration:  defaultOutboxLeaseDuration,
		publishTimeout: defaultOutboxPublishTimeout,
		maxRetries:     defaultOutboxMaxRetries,
		baseRetryDelay: defaultOutboxBaseRetryDelay,
		maxRetryDelay:  defaultOutboxMaxRetryDelay,
		now:            func() time.Time { return time.Now().UTC() },
	}
}

// CalculateBackoff returns exponential backoff delay (base * 2^(attempt-1)) capped at maxDelay.
func CalculateBackoff(attempt int, baseDelay, maxDelay time.Duration) time.Duration {
	if baseDelay <= 0 {
		baseDelay = defaultOutboxBaseRetryDelay
	}
	if maxDelay <= 0 {
		maxDelay = defaultOutboxMaxRetryDelay
	}
	if attempt <= 1 {
		if baseDelay > maxDelay {
			return maxDelay
		}
		return baseDelay
	}

	delay := baseDelay
	for i := 1; i < attempt; i++ {
		if delay >= maxDelay/2 {
			return maxDelay
		}
		delay *= 2
	}
	if delay > maxDelay {
		return maxDelay
	}
	return delay
}

func (p *OutboxProcessor) Start(ctx context.Context) {
	ticker := time.NewTicker(p.pollInterval)
	cleanupTicker := time.NewTicker(1 * time.Hour)
	defer ticker.Stop()
	defer cleanupTicker.Stop()

	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			p.processEvents(ctx)
		case <-cleanupTicker.C:
			cutoff := p.now().Add(-7 * 24 * time.Hour)
			deleted, err := p.repo.DeleteProcessedBefore(ctx, cutoff)
			if err != nil {
				p.logger.Error("Failed to prune old outbox events", zap.Error(err))
			} else if deleted > 0 {
				p.logger.Info("Pruned old outbox events", zap.Int64("deleted", deleted))
			}
		}
	}
}

func (p *OutboxProcessor) processEvents(ctx context.Context) {
	events, err := p.repo.ClaimPending(ctx, p.batchSize, p.leaseDuration)
	if err != nil {
		p.logger.Error("Failed to claim pending outbox events", zap.Error(err))
		return
	}

	for _, event := range events {
		if ctx.Err() != nil {
			return
		}

		msg := kafka.Message{
			Topic: event.Topic,
			Key:   []byte(event.AggregateID),
			Value: []byte(event.Payload),
		}

		pubCtx, cancel := context.WithTimeout(ctx, p.publishTimeout)
		writeErr := p.writer.WriteMessages(pubCtx, msg)
		cancel()

		if writeErr != nil {
			nextAttempt := event.RetryCount + 1
			if nextAttempt >= p.maxRetries {
				p.logger.Error("Outbox event exhausted retries, routing to DEAD_LETTER",
					zap.String("eventID", event.ID.String()),
					zap.String("type", event.Type),
					zap.Int("attempts", nextAttempt),
					zap.Error(writeErr),
				)
				if dlqErr := p.repo.MarkDeadLetter(ctx, event.ID, writeErr.Error()); dlqErr != nil {
					p.logger.Error("Failed to mark outbox event as DEAD_LETTER",
						zap.String("eventID", event.ID.String()),
						zap.Error(dlqErr),
					)
				}
				continue
			}

			delay := CalculateBackoff(nextAttempt, p.baseRetryDelay, p.maxRetryDelay)
			nextRetryAt := p.now().Add(delay)
			p.logger.Warn("Outbox publish failed, scheduling delayed retry",
				zap.String("eventID", event.ID.String()),
				zap.String("type", event.Type),
				zap.Int("attempt", nextAttempt),
				zap.Int("maxRetries", p.maxRetries),
				zap.Duration("retryDelay", delay),
				zap.Error(writeErr),
			)
			if retryErr := p.repo.ScheduleRetry(ctx, event.ID, nextAttempt, nextRetryAt, writeErr.Error()); retryErr != nil {
				p.logger.Error("Failed to schedule outbox retry",
					zap.String("eventID", event.ID.String()),
					zap.Error(retryErr),
				)
			}
			continue
		}

		if err := p.repo.MarkProcessed(ctx, event.ID); err != nil {
			p.logger.Error("Failed to mark outbox event as processed",
				zap.String("eventID", event.ID.String()),
				zap.Error(err),
			)
		} else {
			p.logger.Info("Successfully processed outbox event",
				zap.String("eventID", event.ID.String()),
				zap.String("type", event.Type),
			)
		}
	}
}

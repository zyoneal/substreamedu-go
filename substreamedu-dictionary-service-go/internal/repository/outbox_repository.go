package repository

import (
	"context"
	"fmt"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/model"
)

const (
	defaultOutboxClaimLimit = 100
	defaultOutboxLease      = 60 * time.Second

	claimPendingOutboxQuery = `
		WITH claimed AS (
			SELECT id
			FROM outbox_events
			WHERE (status = 'PENDING' AND next_retry_at <= NOW())
			   OR (status = 'PROCESSING' AND locked_until IS NOT NULL AND locked_until <= NOW())
			ORDER BY next_retry_at ASC, created_at ASC
			LIMIT $1
			FOR UPDATE SKIP LOCKED
		)
		UPDATE outbox_events o
		SET status = 'PROCESSING',
		    locked_until = NOW() + ($2 * INTERVAL '1 millisecond')
		FROM claimed
		WHERE o.id = claimed.id
		RETURNING o.id, o.aggregate_id, o.type, o.payload, o.topic, o.status,
		          o.created_at, o.retry_count, o.next_retry_at, o.locked_until, o.last_error`
)

type OutboxRepository struct {
	db *pgxpool.Pool
}

func NewOutboxRepository(db *pgxpool.Pool) *OutboxRepository {
	return &OutboxRepository{db: db}
}

func (r *OutboxRepository) Save(ctx context.Context, tx pgx.Tx, e *model.OutboxEvent) error {
	var err error
	if e.ID == uuid.Nil {
		e.ID = uuid.New()
	}
	createdAt := e.CreatedAt
	if createdAt.IsZero() {
		createdAt = time.Now().UTC()
	}
	nextRetryAt := e.NextRetryAt
	if nextRetryAt.IsZero() {
		nextRetryAt = createdAt
	}

	const query = `
		INSERT INTO outbox_events (id, aggregate_id, type, payload, topic, status, created_at, retry_count, next_retry_at)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`

	if tx != nil {
		_, err = tx.Exec(ctx, query, e.ID, e.AggregateID, e.Type, e.Payload, e.Topic, e.Status, createdAt, e.RetryCount, nextRetryAt)
	} else {
		_, err = r.db.Exec(ctx, query, e.ID, e.AggregateID, e.Type, e.Payload, e.Topic, e.Status, createdAt, e.RetryCount, nextRetryAt)
	}
	if err != nil {
		return fmt.Errorf("save outbox event %s: %w", e.ID, err)
	}
	return nil
}

// ClaimPending atomically claims up to limit due events (or expired leases) using
// FOR UPDATE SKIP LOCKED and sets a lease deadline so Kafka I/O executes outside
// any database transaction while remaining safe across multiple replicas.
func (r *OutboxRepository) ClaimPending(ctx context.Context, limit int, leaseDuration time.Duration) ([]model.OutboxEvent, error) {
	if limit <= 0 {
		limit = defaultOutboxClaimLimit
	}
	if leaseDuration <= 0 {
		leaseDuration = defaultOutboxLease
	}

	rows, err := r.db.Query(ctx, claimPendingOutboxQuery, limit, leaseDuration.Milliseconds())
	if err != nil {
		return nil, fmt.Errorf("claim pending outbox events: %w", err)
	}
	defer rows.Close()

	result := make([]model.OutboxEvent, 0, limit)
	for rows.Next() {
		var e model.OutboxEvent
		if err := rows.Scan(
			&e.ID,
			&e.AggregateID,
			&e.Type,
			&e.Payload,
			&e.Topic,
			&e.Status,
			&e.CreatedAt,
			&e.RetryCount,
			&e.NextRetryAt,
			&e.LockedUntil,
			&e.LastError,
		); err != nil {
			return nil, fmt.Errorf("scan claimed outbox event: %w", err)
		}
		result = append(result, e)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate claimed outbox events: %w", err)
	}
	return result, nil
}

func (r *OutboxRepository) MarkProcessed(ctx context.Context, id uuid.UUID) error {
	_, err := r.db.Exec(ctx, `
		UPDATE outbox_events
		SET status = 'PROCESSED',
		    processed_at = NOW(),
		    locked_until = NULL
		WHERE id = $1`, id)
	if err != nil {
		return fmt.Errorf("mark outbox event %s processed: %w", id, err)
	}
	return nil
}

// ScheduleRetry returns a claimed outbox event to PENDING with an incremented retry counter and future next_retry_at.
func (r *OutboxRepository) ScheduleRetry(ctx context.Context, id uuid.UUID, retryCount int, nextRetryAt time.Time, reason string) error {
	_, err := r.db.Exec(ctx, `
		UPDATE outbox_events
		SET status = 'PENDING',
		    retry_count = $2,
		    next_retry_at = $3,
		    locked_until = NULL,
		    last_error = $4
		WHERE id = $1`, id, retryCount, nextRetryAt.UTC(), reason)
	if err != nil {
		return fmt.Errorf("schedule retry for outbox event %s: %w", id, err)
	}
	return nil
}

func (r *OutboxRepository) MarkDeadLetter(ctx context.Context, id uuid.UUID, reason string) error {
	_, err := r.db.Exec(ctx, `
		UPDATE outbox_events
		SET status = 'DEAD_LETTER',
		    processed_at = NOW(),
		    locked_until = NULL,
		    last_error = $2
		WHERE id = $1`, id, reason)
	if err != nil {
		return fmt.Errorf("mark outbox event %s dead letter: %w", id, err)
	}
	return nil
}

func (r *OutboxRepository) DeleteProcessedBefore(ctx context.Context, before time.Time) (int64, error) {
	result, err := r.db.Exec(ctx, `DELETE FROM outbox_events WHERE status = 'PROCESSED' AND processed_at < $1`, before)
	if err != nil {
		return 0, fmt.Errorf("delete processed outbox events: %w", err)
	}
	return result.RowsAffected(), nil
}

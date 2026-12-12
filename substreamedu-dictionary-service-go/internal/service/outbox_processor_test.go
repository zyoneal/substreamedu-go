package service

import (
	"context"
	"errors"
	"sync"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/segmentio/kafka-go"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/model"
	"go.uber.org/zap"
)

type retryCall struct {
	nextRetryAt time.Time
	reason      string
	id          uuid.UUID
	retryCount  int
}

type deadLetterCall struct {
	reason string
	id     uuid.UUID
}

type stubOutboxStore struct {
	claimErr      error
	claimed       []model.OutboxEvent
	processedIDs  []uuid.UUID
	retryCalls    []retryCall
	deadLetters   []deadLetterCall
	claimLimit    int
	claimLeaseDur time.Duration
	mu            sync.Mutex
}

func (s *stubOutboxStore) ClaimPending(_ context.Context, limit int, leaseDuration time.Duration) ([]model.OutboxEvent, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.claimLimit = limit
	s.claimLeaseDur = leaseDuration
	if s.claimErr != nil {
		return nil, s.claimErr
	}
	out := make([]model.OutboxEvent, len(s.claimed))
	copy(out, s.claimed)
	return out, nil
}

func (s *stubOutboxStore) MarkProcessed(_ context.Context, id uuid.UUID) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.processedIDs = append(s.processedIDs, id)
	return nil
}

func (s *stubOutboxStore) ScheduleRetry(_ context.Context, id uuid.UUID, retryCount int, nextRetryAt time.Time, reason string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.retryCalls = append(s.retryCalls, retryCall{
		id:          id,
		retryCount:  retryCount,
		nextRetryAt: nextRetryAt,
		reason:      reason,
	})
	return nil
}

func (s *stubOutboxStore) MarkDeadLetter(_ context.Context, id uuid.UUID, reason string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.deadLetters = append(s.deadLetters, deadLetterCall{id: id, reason: reason})
	return nil
}

func (s *stubOutboxStore) DeleteProcessedBefore(_ context.Context, _ time.Time) (int64, error) {
	return 0, nil
}

type stubMessageWriter struct {
	writeFn  func(ctx context.Context, msgs ...kafka.Message) error
	messages []kafka.Message
	mu       sync.Mutex
}

func (w *stubMessageWriter) WriteMessages(ctx context.Context, msgs ...kafka.Message) error {
	w.mu.Lock()
	w.messages = append(w.messages, msgs...)
	fn := w.writeFn
	w.mu.Unlock()
	if fn != nil {
		return fn(ctx, msgs...)
	}
	return nil
}

func TestCalculateBackoff(t *testing.T) {
	t.Parallel()

	base := 5 * time.Second
	maxDelay := 10 * time.Minute

	cases := []struct {
		attempt int
		want    time.Duration
	}{
		{attempt: 0, want: 5 * time.Second},
		{attempt: 1, want: 5 * time.Second},
		{attempt: 2, want: 10 * time.Second},
		{attempt: 3, want: 20 * time.Second},
		{attempt: 4, want: 40 * time.Second},
		{attempt: 7, want: 320 * time.Second},
		{attempt: 8, want: 10 * time.Minute},
		{attempt: 100, want: 10 * time.Minute},
	}

	for _, tc := range cases {
		got := CalculateBackoff(tc.attempt, base, maxDelay)
		if got != tc.want {
			t.Errorf("CalculateBackoff(%d) = %v, want %v", tc.attempt, got, tc.want)
		}
	}
}

func TestOutboxProcessor_PublishesAndMarksProcessed(t *testing.T) {
	t.Parallel()

	eventID := uuid.New()
	store := &stubOutboxStore{
		claimed: []model.OutboxEvent{
			{
				ID:          eventID,
				AggregateID: "user-123",
				Type:        "WORD_REVIEWED",
				Payload:     `{"cardId":42}`,
				Topic:       "word-reviewed-events",
				Status:      model.OutboxProcessing,
			},
		},
	}
	writer := &stubMessageWriter{}
	proc := NewOutboxProcessor(store, writer, zap.NewNop())

	proc.processEvents(context.Background())

	if store.claimLimit != defaultOutboxBatchSize {
		t.Fatalf("expected claim limit %d, got %d", defaultOutboxBatchSize, store.claimLimit)
	}
	if store.claimLeaseDur != defaultOutboxLeaseDuration {
		t.Fatalf("expected lease duration %v, got %v", defaultOutboxLeaseDuration, store.claimLeaseDur)
	}
	if len(writer.messages) != 1 {
		t.Fatalf("expected 1 kafka message, got %d", len(writer.messages))
	}
	if writer.messages[0].Topic != "word-reviewed-events" || string(writer.messages[0].Key) != "user-123" {
		t.Errorf("unexpected kafka message: %+v", writer.messages[0])
	}
	if len(store.processedIDs) != 1 || store.processedIDs[0] != eventID {
		t.Fatalf("expected event %s marked processed, got %v", eventID, store.processedIDs)
	}
	if len(store.retryCalls) != 0 || len(store.deadLetters) != 0 {
		t.Errorf("expected zero retries/dead-letters, got retries=%d dlq=%d", len(store.retryCalls), len(store.deadLetters))
	}
}

func TestOutboxProcessor_SchedulesExponentialBackoffOnTransientError(t *testing.T) {
	t.Parallel()

	fixedNow := time.Date(2026, 12, 5, 12, 0, 0, 0, time.UTC)
	eventID := uuid.New()
	store := &stubOutboxStore{
		claimed: []model.OutboxEvent{
			{
				ID:          eventID,
				AggregateID: "user-456",
				Type:        "WORD_REVIEWED",
				Payload:     `{"cardId":99}`,
				Topic:       "word-reviewed-events",
				RetryCount:  2, // next attempt is 3 -> 20s delay
			},
		},
	}
	writer := &stubMessageWriter{
		writeFn: func(_ context.Context, _ ...kafka.Message) error {
			return errors.New("kafka broker unavailable")
		},
	}
	proc := NewOutboxProcessor(store, writer, zap.NewNop())
	proc.now = func() time.Time { return fixedNow }

	proc.processEvents(context.Background())

	if len(store.deadLetters) != 0 {
		t.Fatalf("transient outage must NOT dead-letter on attempt 3; got %+v", store.deadLetters)
	}
	if len(store.retryCalls) != 1 {
		t.Fatalf("expected 1 retry scheduled, got %d", len(store.retryCalls))
	}
	rc := store.retryCalls[0]
	if rc.id != eventID || rc.retryCount != 3 {
		t.Errorf("unexpected retry call: %+v", rc)
	}
	wantNext := fixedNow.Add(20 * time.Second)
	if !rc.nextRetryAt.Equal(wantNext) {
		t.Errorf("nextRetryAt = %v, want %v", rc.nextRetryAt, wantNext)
	}
	if rc.reason != "kafka broker unavailable" {
		t.Errorf("unexpected retry error reason: %q", rc.reason)
	}
}

func TestOutboxProcessor_DeadLettersOnlyAfterMaxRetriesExhausted(t *testing.T) {
	t.Parallel()

	eventID := uuid.New()
	store := &stubOutboxStore{
		claimed: []model.OutboxEvent{
			{
				ID:          eventID,
				AggregateID: "user-789",
				Type:        "WORD_REVIEWED",
				Payload:     `{}`,
				Topic:       "word-reviewed-events",
				RetryCount:  defaultOutboxMaxRetries - 1, // final attempt
			},
		},
	}
	writer := &stubMessageWriter{
		writeFn: func(_ context.Context, _ ...kafka.Message) error {
			return errors.New("permanent broker rejection")
		},
	}
	proc := NewOutboxProcessor(store, writer, zap.NewNop())

	proc.processEvents(context.Background())

	if len(store.retryCalls) != 0 {
		t.Fatalf("expected 0 retries after exhaustion, got %d", len(store.retryCalls))
	}
	if len(store.deadLetters) != 1 {
		t.Fatalf("expected 1 dead-letter call, got %d", len(store.deadLetters))
	}
	if store.deadLetters[0].id != eventID || store.deadLetters[0].reason != "permanent broker rejection" {
		t.Errorf("unexpected dead-letter call: %+v", store.deadLetters[0])
	}
}

func TestOutboxProcessor_IsolatesFailuresWithinBatch(t *testing.T) {
	t.Parallel()

	failID := uuid.New()
	okID := uuid.New()
	store := &stubOutboxStore{
		claimed: []model.OutboxEvent{
			{ID: failID, AggregateID: "fail-key", Topic: "word-reviewed-events", Payload: `{}`},
			{ID: okID, AggregateID: "ok-key", Topic: "word-reviewed-events", Payload: `{}`},
		},
	}
	writer := &stubMessageWriter{
		writeFn: func(_ context.Context, msgs ...kafka.Message) error {
			if len(msgs) > 0 && string(msgs[0].Key) == "fail-key" {
				return errors.New("temporary timeout")
			}
			return nil
		},
	}
	proc := NewOutboxProcessor(store, writer, zap.NewNop())

	proc.processEvents(context.Background())

	if len(store.retryCalls) != 1 || store.retryCalls[0].id != failID {
		t.Errorf("expected failID scheduled for retry, got %+v", store.retryCalls)
	}
	if len(store.processedIDs) != 1 || store.processedIDs[0] != okID {
		t.Errorf("expected okID marked processed despite prior failure, got %+v", store.processedIDs)
	}
}

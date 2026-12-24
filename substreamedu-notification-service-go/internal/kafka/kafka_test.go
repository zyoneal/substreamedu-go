package kafka

import (
	"context"
	"errors"
	"fmt"
	"net"
	"testing"
	"time"

	"github.com/segmentio/kafka-go"
	"github.com/segmentio/kafka-go/protocol/metadata"
	"github.com/segmentio/kafka-go/protocol/produce"
	"go.uber.org/zap"

	"github.com/substreamedu/substreamedu-notification-service/internal/config"
)

// emptyBroker starts without topics. Like a real broker, it creates one only when
// the metadata request allows it, and answers that request with an error because
// the new topic has no leader yet.
type emptyBroker struct {
	produced []string
	requests int
	down     bool
	created  bool
}

func (b *emptyBroker) RoundTrip(_ context.Context, _ net.Addr, req kafka.Request) (kafka.Response, error) {
	switch r := req.(type) {
	case *metadata.Request:
		b.requests++
		topic := metadata.ResponseTopic{Name: r.TopicNames[0]}
		switch {
		case b.down:
			return nil, errors.New("broker is down")
		case b.created:
			topic.Partitions = make([]metadata.ResponsePartition, 1)
		case r.AllowAutoTopicCreation:
			b.created = true
			topic.ErrorCode = int16(kafka.LeaderNotAvailable)
		default:
			topic.ErrorCode = int16(kafka.UnknownTopicOrPartition)
		}
		return &metadata.Response{Topics: []metadata.ResponseTopic{topic}}, nil
	case *produce.Request:
		name := r.Topics[0].Topic
		b.produced = append(b.produced, name)
		return &produce.Response{Topics: []produce.ResponseTopic{{
			Topic:      name,
			Partitions: make([]produce.ResponsePartition, 1),
		}}}, nil
	}
	return nil, fmt.Errorf("unexpected request %T", req)
}

func newTestConsumer(t *testing.T, broker *emptyBroker) *Consumer {
	t.Helper()
	consumer := NewConsumer(&config.KafkaConfig{
		Brokers: "127.0.0.1:1",
		GroupID: "test",
		Topic:   "events",
	}, zap.NewNop(), nil)
	consumer.dlqWriter.Transport = broker
	consumer.dlqRetryDelay = time.Millisecond
	t.Cleanup(func() { _ = consumer.Close() })
	return consumer
}

func TestFirstDeadLetterCreatesTopic(t *testing.T) {
	broker := &emptyBroker{}
	consumer := newTestConsumer(t, broker)

	if err := consumer.writeDeadLetter(context.Background(), kafka.Message{Value: []byte("not-json")}); err != nil {
		t.Fatalf("dead letter was not delivered: %v", err)
	}
	if len(broker.produced) != 1 || broker.produced[0] != "events-dlq" {
		t.Fatalf("produced to %v, want one message in events-dlq", broker.produced)
	}
}

func TestDeadLetterRetriesAreBounded(t *testing.T) {
	broker := &emptyBroker{down: true}
	consumer := newTestConsumer(t, broker)

	if err := consumer.writeDeadLetter(context.Background(), kafka.Message{Value: []byte("not-json")}); err == nil {
		t.Fatal("expected an error from a broker that is down")
	}
	if broker.requests != dlqAttempts {
		t.Fatalf("made %d attempts, want %d", broker.requests, dlqAttempts)
	}
}

func TestDeadLetterRetryStopsOnShutdown(t *testing.T) {
	broker := &emptyBroker{down: true}
	consumer := newTestConsumer(t, broker)
	consumer.dlqRetryDelay = time.Hour
	ctx, cancel := context.WithTimeout(context.Background(), 50*time.Millisecond)
	defer cancel()

	if err := consumer.writeDeadLetter(ctx, kafka.Message{Value: []byte("not-json")}); !errors.Is(err, context.DeadlineExceeded) {
		t.Fatalf("got %v, want the context error", err)
	}
}

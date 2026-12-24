package kafka

import (
	"context"
	"encoding/json"
	"strings"
	"time"

	"github.com/segmentio/kafka-go"
	"github.com/substreamedu/substreamedu-notification-service/internal/config"
	"github.com/substreamedu/substreamedu-notification-service/internal/dto"
	"go.uber.org/zap"
)

type Producer struct {
	writer *kafka.Writer
	logger *zap.Logger
}

func NewProducer(cfg *config.KafkaConfig, logger *zap.Logger) *Producer {
	writer := &kafka.Writer{
		Addr:         kafka.TCP(strings.Split(cfg.Brokers, ",")...),
		Topic:        cfg.Topic,
		Balancer:     &kafka.LeastBytes{},
		BatchSize:    100,
		BatchTimeout: 1 * time.Second,
		RequiredAcks: kafka.RequireOne,
	}

	return &Producer{
		writer: writer,
		logger: logger,
	}
}

func (p *Producer) PublishWordReviewed(ctx context.Context, event *dto.WordReviewedEvent) error {
	data, err := json.Marshal(event)
	if err != nil {
		return err
	}

	msg := kafka.Message{
		Key:   []byte(event.UserID.String()),
		Value: data,
	}

	err = p.writer.WriteMessages(ctx, msg)
	if err != nil {
		p.logger.Error("Failed to publish event",
			zap.Error(err),
			zap.String("userId", event.UserID.String()),
		)
		return err
	}

	p.logger.Info("Published word reviewed event",
		zap.String("userId", event.UserID.String()),
		zap.Int64("wordId", event.WordID),
	)

	return nil
}

func (p *Producer) Close() error {
	return p.writer.Close()
}

const (
	dlqAttempts   = 5
	dlqRetryDelay = 500 * time.Millisecond
)

type Consumer struct {
	reader        *kafka.Reader
	dlqWriter     *kafka.Writer
	dlqRetryDelay time.Duration
	logger        *zap.Logger
	handler       func(event *dto.WordReviewedEvent)
}

func NewConsumer(cfg *config.KafkaConfig, logger *zap.Logger, handler func(event *dto.WordReviewedEvent)) *Consumer {
	brokers := strings.Split(cfg.Brokers, ",")
	reader := kafka.NewReader(kafka.ReaderConfig{
		Brokers:        brokers,
		Topic:          cfg.Topic,
		GroupID:        cfg.GroupID,
		MinBytes:       10e3,
		MaxBytes:       10e6,
		MaxWait:        1 * time.Second,
		CommitInterval: time.Second,
	})

	dlqWriter := &kafka.Writer{
		Addr:         kafka.TCP(brokers...),
		Topic:        cfg.Topic + "-dlq",
		Balancer:     &kafka.LeastBytes{},
		RequiredAcks: kafka.RequireOne,
		// Nothing else creates this topic, so the first dead letter has to.
		AllowAutoTopicCreation: true,
	}

	return &Consumer{
		reader:        reader,
		dlqWriter:     dlqWriter,
		dlqRetryDelay: dlqRetryDelay,
		logger:        logger,
		handler:       handler,
	}
}

func (c *Consumer) Start(ctx context.Context) {
	go func() {
		for {
			select {
			case <-ctx.Done():
				return
			default:
				msg, err := c.reader.ReadMessage(ctx)
				if err != nil {
					if ctx.Err() != nil {
						return
					}
					c.logger.Error("Failed to read message", zap.Error(err))
					time.Sleep(5 * time.Second)
					continue
				}

				var event dto.WordReviewedEvent
				if err := json.Unmarshal(msg.Value, &event); err != nil {
					c.logger.Error("Failed to unmarshal event, routing to DLQ",
						zap.Error(err),
						zap.ByteString("body", msg.Value),
					)
					dlqMsg := kafka.Message{
						Key:   msg.Key,
						Value: msg.Value,
						Headers: []kafka.Header{
							{Key: "x-original-topic", Value: []byte(c.reader.Config().Topic)},
							{Key: "x-error-reason", Value: []byte("unmarshal_error: " + err.Error())},
							{Key: "x-failed-at", Value: []byte(time.Now().UTC().Format(time.RFC3339))},
						},
					}
					if dlqErr := c.writeDeadLetter(ctx, dlqMsg); dlqErr != nil {
						c.logger.Error("Failed to forward bad message to DLQ", zap.Error(dlqErr))
					} else {
						c.logger.Info("Forwarded malformed message to DLQ topic", zap.String("topic", c.reader.Config().Topic+"-dlq"))
					}

					if commitErr := c.reader.CommitMessages(ctx, msg); commitErr != nil {
						c.logger.Error("Failed to commit offset for bad message", zap.Error(commitErr))
					}
					continue
				}

				c.logger.Info("Received word reviewed event",
					zap.String("userId", event.UserID.String()),
					zap.Int64("wordId", event.WordID),
				)

				c.handler(&event)
			}
		}
	}()
}

// writeDeadLetter retries because the broker rejects the write that creates the
// topic, and kafka-go returns that error without retrying. The attempts are
// bounded so that one bad message cannot stall the partition.
func (c *Consumer) writeDeadLetter(ctx context.Context, msg kafka.Message) error {
	delay := c.dlqRetryDelay
	for attempt := 1; ; attempt++ {
		err := c.dlqWriter.WriteMessages(ctx, msg)
		if err == nil || attempt == dlqAttempts {
			return err
		}
		select {
		case <-ctx.Done():
			return ctx.Err()
		case <-time.After(delay):
		}
		delay *= 2
	}
}

func (c *Consumer) Close() error {
	_ = c.dlqWriter.Close()
	return c.reader.Close()
}

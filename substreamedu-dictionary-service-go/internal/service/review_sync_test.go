package service

import (
	"context"
	"errors"
	"os"
	"path/filepath"
	"strconv"
	"sync"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/dto"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/repository"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/service/fsrs"
	"go.uber.org/zap"
)

// Use an isolated local pgvector test instance. Each run owns a fresh schema.
func TestReviewSyncPostgres(t *testing.T) {
	port := os.Getenv("REVIEW_TEST_PG_PORT")
	if port == "" {
		t.Skip("set REVIEW_TEST_PG_PORT to a disposable local pgvector instance")
	}
	if _, err := strconv.ParseUint(port, 10, 16); err != nil {
		t.Fatal(err)
	}
	ctx, cancel := context.WithTimeout(context.Background(), 25*time.Second)
	defer cancel()
	cfg, err := pgxpool.ParseConfig("postgres://postgres@127.0.0.1:" + port + "/review_test?sslmode=disable")
	if err != nil {
		t.Fatal(err)
	}
	schema := "test_" + uuid.New().String()[:8]
	cfg.ConnConfig.RuntimeParams["search_path"] = schema + ",public"
	db, err := pgxpool.NewWithConfig(ctx, cfg)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	exec := func(sql string, args ...any) {
		t.Helper()
		if _, err := db.Exec(ctx, sql, args...); err != nil {
			t.Fatal(err)
		}
	}
	exec("CREATE SCHEMA " + schema)
	defer db.Exec(ctx, "DROP SCHEMA "+schema+" CASCADE")
	migrate := func(file string) {
		t.Helper()
		data, err := os.ReadFile(file)
		if err != nil {
			t.Fatal(err)
		}
		exec(string(data))
	}
	files, err := filepath.Glob("../repository/migrations/*.up.sql")
	if err != nil {
		t.Fatal(err)
	}
	for _, file := range files {
		migrate(file)
	}
	migrate("../repository/migrations/000014_review_receipts.down.sql")
	migrate("../repository/migrations/000014_review_receipts.up.sql")
	logger := zap.NewNop()
	repo := repository.NewDictionaryRepository(db)
	svc := NewLearningService(repo, NewOutboxService(repository.NewOutboxRepository(db), logger), fsrs.NewEngine(fsrs.RealClock{}), db, nil, nil, logger)
	user := uuid.New()
	exec(`INSERT INTO dictionary(id,user_id,resource_name,highlighted_text,translated_text,transcription,context)
 VALUES (1,$1,'book','rain','rain','','rain'),(2,$1,'book','sun','sun','','sun')`, user)
	check := func(reviews, receipts int) {
		t.Helper()
		var n, history, events, records int
		err := db.QueryRow(ctx, `SELECT sum(total_reviews), (SELECT count(*) FROM review_log),
 (SELECT count(*) FROM outbox_events),(SELECT count(*) FROM review_receipts) FROM dictionary`).Scan(&n, &history, &events, &records)
		if err != nil || n != reviews || history != reviews || events != reviews || records != receipts {
			t.Fatalf("reviews=%d history=%d outbox=%d receipts=%d err=%v", n, history, events, records, err)
		}
	}
	zero := 0
	req := dto.SyncReviewRequest{ReviewID: uuid.New(), ExpectedReviews: &zero, Rating: "remember", ResponseTimeMs: 800}
	var wg sync.WaitGroup
	responses := make([]dto.ReviewReceipt, 8)
	for i := range responses {
		wg.Add(1)
		go func(i int) {
			defer wg.Done()
			r, err := svc.SyncReview(ctx, user, 1, req, time.UTC)
			if err != nil {
				t.Error(err)
				return
			}
			responses[i] = *r
		}(i)
	}
	wg.Wait()
	for _, r := range responses {
		if r != responses[0] || r.TotalReviews != 1 || r.ReviewID != req.ReviewID {
			t.Fatal(r)
		}
	}
	check(1, 1)
	changed := req
	changed.Rating = "forgot"
	if _, err := svc.SyncReview(ctx, user, 1, changed, time.UTC); !errors.Is(err, repository.ErrReviewConflict) {
		t.Fatal(err)
	}
	if _, err := svc.SyncReview(ctx, user, 2, req, time.UTC); !errors.Is(err, repository.ErrReviewConflict) {
		t.Fatal(err)
	}
	if _, err := svc.SyncReview(ctx, uuid.New(), 1, req, time.UTC); !errors.Is(err, pgx.ErrNoRows) {
		t.Fatal(err)
	}
	changed.ReviewID = uuid.New()
	if _, err := svc.SyncReview(ctx, user, 1, changed, time.UTC); !errors.Is(err, repository.ErrReviewConflict) {
		t.Fatal(err)
	}
	check(1, 1)
	// A second client (legacy Telegram endpoint) advances the same card.
	if _, err := svc.ReviewCardWithUserAndLocation(ctx, user, 1, "forgot", 450, time.UTC); err != nil {
		t.Fatal(err)
	}
	replay, err := svc.SyncReview(ctx, user, 1, req, time.UTC)
	if err != nil || *replay != responses[0] {
		t.Fatal(replay, err)
	}
	one := 1
	changed.ExpectedReviews = &one
	if _, err := svc.SyncReview(ctx, user, 1, changed, time.UTC); !errors.Is(err, repository.ErrReviewConflict) {
		t.Fatal(err)
	}
	check(2, 1)
	// Force a failure at the last write and verify a full rollback before retry.
	exec("ALTER TABLE review_receipts ADD CONSTRAINT reject_card CHECK (card_id <> 2)")
	changed.ExpectedReviews = &zero
	if _, err := svc.SyncReview(ctx, user, 2, changed, time.UTC); err == nil {
		t.Fatal("expected rollback")
	}
	check(2, 1)
	exec("ALTER TABLE review_receipts DROP CONSTRAINT reject_card")
	if _, err := svc.SyncReview(ctx, user, 2, changed, time.UTC); err != nil {
		t.Fatal(err)
	}
	check(3, 2)
	card, err := svc.ReviewRepeat(ctx, user, 2, changed.ReviewID)
	if err != nil || card.ID != 2 || card.TotalReviews != 1 {
		t.Fatal(card, err)
	}
	if _, err := svc.ReviewRepeat(ctx, uuid.New(), 2, changed.ReviewID); !errors.Is(err, pgx.ErrNoRows) {
		t.Fatal(err)
	}
	if _, err := svc.ReviewCardWithUserAndLocation(ctx, user, 2, "remember", 450, time.UTC); err != nil {
		t.Fatal(err)
	}
	if _, err := svc.ReviewRepeat(ctx, user, 2, changed.ReviewID); !errors.Is(err, pgx.ErrNoRows) {
		t.Fatal(err)
	}
	check(4, 2)
}

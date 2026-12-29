package repository

import (
	"context"
	"errors"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/dto"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/model"
)

// ErrReviewConflict indicates a stale answer or a reused ID with a different payload.
var ErrReviewConflict = errors.New("review already changed or identifier reused")

// ReviewReceiptFor checks for replay after the caller has locked the card.
func ReviewReceiptFor(ctx context.Context, tx pgx.Tx, user uuid.UUID, cardID int64, req dto.SyncReviewRequest) (*dto.ReviewReceipt, error) {
	var repeat, matches bool
	var due *time.Time
	err := tx.QueryRow(ctx, `SELECT repeat_in_session,learning_due,
   (card_id=$3 AND expected_reviews=$4 AND rating=$5 AND response_time_ms=$6)
   FROM review_receipts WHERE user_id=$1 AND review_id=$2`,
		user, req.ReviewID, cardID, *req.ExpectedReviews, req.Rating, req.ResponseTimeMs).Scan(&repeat, &due, &matches)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	if !matches {
		return nil, ErrReviewConflict
	}
	return &dto.ReviewReceipt{ReviewID: req.ReviewID, TotalReviews: *req.ExpectedReviews + 1, RepeatInSession: repeat, LearningDue: due}, nil
}

// SaveReviewReceipt records an accepted answer in the scheduling transaction.
func SaveReviewReceipt(ctx context.Context, tx pgx.Tx, user uuid.UUID, cardID int64, req dto.SyncReviewRequest, repeat bool, due *time.Time) error {
	tag, err := tx.Exec(ctx, `INSERT INTO review_receipts
 (user_id,review_id,card_id,expected_reviews,rating,response_time_ms,repeat_in_session,learning_due)
 VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT (user_id,review_id) DO NOTHING`,
		user, req.ReviewID, cardID, *req.ExpectedReviews, req.Rating, req.ResponseTimeMs, repeat, due)
	if err != nil {
		return err
	}
	if tag.RowsAffected() != 1 {
		return ErrReviewConflict
	}
	return nil
}

// FindReviewRepeat retrieves a card still due for its confirmed in-session repeat.
func (r *DictionaryRepository) FindReviewRepeat(ctx context.Context, user uuid.UUID, id int64, reviewID uuid.UUID) (*model.Dictionary, error) {
	return scanDictionaryCard(r.db.QueryRow(ctx, cardSelect+`
 WHERE id=$1 AND user_id=$2 AND learning_due <= timezone('UTC',now()) AND EXISTS (
   SELECT 1 FROM review_receipts rr
   WHERE rr.user_id=$2 AND rr.review_id=$3 AND rr.card_id=$1
     AND rr.repeat_in_session AND rr.expected_reviews+1=dictionary.total_reviews
 )`, id, user, reviewID))
}

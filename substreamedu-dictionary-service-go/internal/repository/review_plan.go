package repository

import (
	"context"
	"os"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/dto"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/model"
)

// ReviewPlan is also the dashboard's source of truth. Only IDs cross the
// planning boundary, so statistics never have to load the card text.
type ReviewPlan struct {
	dto.ReviewTiming
	IDs      []int64
	Due      int64
	NewCards int64
	NewWords int64
	// Remaining counts every card open today, beyond the 50 of one session.
	Remaining int64
	// Forgotten counts words waiting for their short step.
	Forgotten int64
}

// Count introductions across all sessions and filters. The workload includes
// completed scheduled reviews, so refreshing cannot refill the day's budget.
const workloadSQL = `
 WITH work AS (
  SELECT count(*) FILTER (WHERE state='new' AND direction<>1) AS started,
         count(*) FILTER (WHERE state='review') AS completed
  FROM review_log WHERE user_id=$1 AND study_day=$2::date
 ), load AS (
  SELECT count(*) AS waiting FROM dictionary
  WHERE user_id=$1 AND status='review' AND next_repetition_date <= $2::date
    AND (last_reviewed IS NULL OR last_reviewed < $2::date)
 ), budget AS (
  SELECT greatest(0,least(15,(50-waiting-completed)/2)-started) AS remaining FROM work,load
 )`

// A reverse becomes an obligation after reinforcement. Even when both sides
// are overdue, the older obligation wins and the other waits one local day.
// Apply filters after choosing the sibling so changing filters cannot unbury it.
const eligibleSQL = workloadSQL + `,
 linked AS (
  SELECT d.id, coalesce(d.recognition_id,d.id) AS pair, d.status, d.card_type,
    d.last_reviewed,d.next_repetition_date,d.learning_due,d.created_on,
    d.difficulty_score,
    CASE WHEN d.card_type=1 AND d.status='new' AND $3 AND s.id IS NOT NULL THEN
      CASE WHEN s.status IN ('review','mastered') AND s.last_reviewed IS NOT NULL
        THEN s.last_reviewed + CASE WHEN s.repetition_level<2 THEN 2 ELSE 1 END END
      ELSE '-infinity'::date END AS unlock,
    bool_or(d.last_reviewed >= $2::date) OVER (PARTITION BY coalesce(d.recognition_id,d.id)) AS seen,
    bool_or(d.status='learning' AND d.learning_due IS NOT NULL)
      OVER (PARTITION BY coalesce(d.recognition_id,d.id)) AS pending,
    bool_or(d.last_reviewed >= $2::date AND d.card_type=0)
      OVER (PARTITION BY coalesce(d.recognition_id,d.id)) AS saw_primary,
    bool_or(d.last_reviewed >= $2::date AND d.card_type=1)
      OVER (PARTITION BY coalesce(d.recognition_id,d.id)) AS saw_reverse
  FROM dictionary d LEFT JOIN dictionary s ON s.id=d.recognition_id AND s.user_id=d.user_id
  WHERE d.user_id=$1 /*pair*/
 ), candidates AS (
  SELECT *, CASE
    WHEN status='learning' THEN 0
    WHEN status='new' AND card_type=1 AND $3 THEN 1
    WHEN status='review' THEN 2 ELSE 3 END AS priority,
    CASE WHEN status='new' THEN nullif(unlock,'-infinity'::date) ELSE next_repetition_date END AS due
  FROM linked
  WHERE (status='learning' AND (learning_due<=timezone('UTC',now()) OR last_reviewed IS NULL OR learning_due IS NULL)
    AND (NOT $3 OR NOT coalesce(CASE WHEN card_type=1 THEN saw_primary ELSE saw_reverse END,false)))
    OR ((NOT coalesce(seen OR pending,false) OR NOT $3) AND (
      (status='review' AND (last_reviewed IS NULL OR last_reviewed<$2::date)
        AND (next_repetition_date IS NULL OR next_repetition_date<=$2::date))
      OR (status='new' AND unlock<=$2::date)))
 ), ranked AS (
  SELECT *, row_number() OVER (PARTITION BY CASE WHEN $3 THEN pair ELSE id END
      ORDER BY priority, due, last_reviewed, id) AS sibling
  FROM candidates
 ), eligible AS (
  SELECT r.* FROM ranked r JOIN dictionary d ON d.id=r.id WHERE r.sibling=1 /*filter*/
 )`

const reviewPlanSQL = eligibleSQL + `, selected AS (
  SELECT * FROM (
    SELECT *, row_number() OVER (PARTITION BY priority ORDER BY created_on,id) AS pos
    FROM eligible
  ) numbered WHERE priority<>3 OR pos<=(SELECT remaining FROM budget)
  ORDER BY priority=3, priority<>0, due NULLS FIRST, priority, learning_due, difficulty_score DESC,created_on,id
  LIMIT 50
 )
 SELECT array(SELECT id FROM selected),
   (SELECT count(*) FROM eligible WHERE status<>'new'),
   (SELECT count(*) FROM selected WHERE status='new'),
   (SELECT count(*) FROM selected WHERE status='new' AND card_type<>1),
   (SELECT min(l.learning_due) FROM linked l JOIN dictionary d ON d.id=l.id
    WHERE l.status='learning' AND l.learning_due>timezone('UTC',now()) /*filter*/),
   (SELECT min(l.unlock) FROM linked l JOIN dictionary d ON d.id=l.id
    WHERE l.unlock>$2::date /*filter*/),
   (SELECT count(*) FILTER (WHERE priority<>3)
      + least(count(*) FILTER (WHERE priority=3),(SELECT remaining FROM budget)) FROM eligible),
   (SELECT count(DISTINCT l.pair) FROM linked l JOIN dictionary d ON d.id=l.id
    WHERE l.status='learning' AND l.learning_due>timezone('UTC',now()) /*filter*/)`

// Plan computes a filtered daily queue for the learner’s calendar day.
func (r *DictionaryRepository) Plan(ctx context.Context, user uuid.UUID, day time.Time, filter dto.SessionFilter) (ReviewPlan, error) {
	var plan ReviewPlan
	var unlock *time.Time
	clause, args := buildSessionFilterClause("d.", filter, 4)
	query := strings.ReplaceAll(reviewPlanSQL, "/*filter*/", clause)
	args = append([]any{user, day, os.Getenv("SRS_GATE_PRODUCTION_CARDS") != "false"}, args...)
	err := r.db.QueryRow(ctx, query, args...).Scan(&plan.IDs, &plan.Due, &plan.NewCards, &plan.NewWords, &plan.NextLearningDue, &unlock, &plan.Remaining, &plan.Forgotten)
	if unlock != nil {
		plan.NextProductionDate = unlock.Format(time.DateOnly)
	}
	return plan, err
}

// PlannedCards reads the chosen cards in their planned order.
func (r *DictionaryRepository) PlannedCards(ctx context.Context, user uuid.UUID, ids []int64) ([]model.Dictionary, error) {
	if len(ids) == 0 {
		return nil, nil
	}
	rows, err := r.db.Query(ctx, `SELECT `+newCardColumns+` FROM dictionary
 WHERE user_id=$1 AND id=ANY($2::bigint[]) ORDER BY array_position($2::bigint[],id)`, user, ids)
	if err != nil {
		return nil, err
	}
	return scanNewCardRows(rows)
}

// CheckReview verifies the same pair and budget as Plan under a per-user
// transaction lock. The lookup is restricted to the submitted pair because
// other due items and filters can legitimately change while a deck is open.
func CheckReview(ctx context.Context, tx pgx.Tx, user uuid.UUID, id int64, day time.Time) error {
	if _, err := tx.Exec(ctx, `SELECT pg_advisory_xact_lock(hashtextextended($1,0))`, user.String()); err != nil {
		return err
	}
	const pair = `AND (d.id=(SELECT coalesce(recognition_id,id) FROM dictionary WHERE user_id=$1 AND id=$4)
 OR d.recognition_id=(SELECT coalesce(recognition_id,id) FROM dictionary WHERE user_id=$1 AND id=$4))`
	query := strings.Replace(eligibleSQL, "/*pair*/", pair, 1) + `
 SELECT EXISTS(SELECT 1 FROM eligible WHERE id=$4 AND (priority<>3 OR (SELECT remaining FROM budget)>0))`
	var allowed bool
	if err := tx.QueryRow(ctx, query, user, day, os.Getenv("SRS_GATE_PRODUCTION_CARDS") != "false", id).Scan(&allowed); err != nil {
		return err
	}
	if !allowed {
		return ErrReviewConflict
	}
	return nil
}

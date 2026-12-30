package repository

import (
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/dto"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/model"
)

// Run against the real planner in TestMigrationsOnEmptyDatabase instead of
// duplicating the SQL in a test-only predicate.
func checkDuePlan(t *testing.T, db *pgxpool.Pool) {
	ctx := t.Context()
	r := NewDictionaryRepository(db)
	t.Setenv("SRS_GATE_PRODUCTION_CARDS", "true")
	user := uuid.New()
	day := time.Date(2026, 12, 30, 0, 0, 0, 0, time.FixedZone("ahead", 14*3600))
	add := func(sql string, args ...any) {
		_, err := db.Exec(ctx, sql, args...)
		require.NoError(t, err)
	}
	pair := func(resource string) int64 {
		a := model.Dictionary{UserID: user, Source: resource, Word: "bank", Translation: resource, Status: "new", EaseFactor: 2.5}
		b := a
		b.CardType = 1
		require.NoError(t, r.SaveNewPair(ctx, &a, &b))
		return a.ID
	}
	primary := pair("finance")
	pair("river")
	check := func(at time.Time, expected ...int) {
		plan, err := r.Plan(ctx, user, at, dto.SessionFilter{ResourceName: "finance", ItemKind: "words"})
		require.NoError(t, err)
		cards, err := r.PlannedCards(ctx, user, plan.IDs)
		require.NoError(t, err)
		require.Len(t, cards, len(expected))
		for i, kind := range expected {
			require.Equal(t, kind, cards[i].CardType)
		}
	}
	check(day, 0)
	add(`UPDATE dictionary SET status='review',repetition_level=1,last_reviewed=$2::date,next_repetition_date=$2::date+1 WHERE id=$1`, primary, day)
	check(day)
	check(day.AddDate(0, 0, 1), 0)
	add(`UPDATE dictionary SET repetition_level=2,last_reviewed=$2::date+1,next_repetition_date=$2::date+5 WHERE id=$1`, primary, day)
	check(day.AddDate(0, 0, 1))
	check(day.AddDate(0, 0, 2), 1)
	check(day.AddDate(0, 0, 7), 1)
	add(`UPDATE dictionary SET status='review',last_reviewed=$2::date+6,next_repetition_date=$2::date+7 WHERE recognition_id=$1`, primary, day)
	check(day.AddDate(0, 0, 7), 0)
	add(`UPDATE dictionary SET status='learning',last_reviewed=$2::date,learning_due=timezone('UTC',now())+interval '1 minute' WHERE id=$1`, primary, day)
	// The retry crosses local midnight. Its sibling would otherwise be due first.
	add(`UPDATE dictionary SET last_reviewed=$2::date-1,next_repetition_date=$2::date WHERE recognition_id=$1`, primary, day)
	add(`UPDATE dictionary SET last_reviewed=$2::date-1 WHERE id=$1`, primary, day)
	check(day)
	add(`UPDATE dictionary SET last_reviewed=$2::date WHERE id=$1`, primary, day)
	check(day)
	add(`UPDATE dictionary SET learning_due=timezone('UTC',now())-interval '1 minute' WHERE id=$1`, primary)
	check(day, 0)
	add(`INSERT INTO dictionary(user_id,resource_name,highlighted_text,translated_text,context,status,last_reviewed,learning_due)
 SELECT $1,'miss','retry','x','','learning',$2,timezone('UTC',now())-interval '1 minute' FROM generate_series(1,48)`, user, day)
	stats, err := r.GetDictionaryStats(ctx, user, day)
	require.NoError(t, err)
	assert.EqualValues(t, 49, stats.DueToday)
	assert.EqualValues(t, 50, stats.SessionCards)
	// 80 overdue cards: the session holds 50, the count shows them all.
	add(`INSERT INTO dictionary(user_id,resource_name,highlighted_text,translated_text,context,status,last_reviewed,next_repetition_date)
 SELECT $1,'backlog','late','x','','review',$2::date-9,$2::date-1 FROM generate_series(1,80)`, user, day)
	backlog, err := r.Plan(ctx, user, day, dto.SessionFilter{ResourceName: "backlog"})
	require.NoError(t, err)
	assert.Len(t, backlog.IDs, 50)
	assert.EqualValues(t, 80, backlog.Remaining)
	assert.Zero(t, backlog.Forgotten)
	// Two forgotten words wait; both sides of one pair are one word.
	add(`UPDATE dictionary SET status='learning',last_reviewed=$2::date,learning_due=timezone('UTC',now())+interval '10 minutes'
 WHERE id IN (SELECT id FROM dictionary WHERE user_id=$1 AND resource_name='backlog' ORDER BY id LIMIT 1)
    OR (user_id=$1 AND resource_name='river')`, user, day)
	backlog, err = r.Plan(ctx, user, day, dto.SessionFilter{ResourceName: "backlog"})
	require.NoError(t, err)
	assert.EqualValues(t, 79, backlog.Remaining)
	assert.EqualValues(t, 1, backlog.Forgotten)
	all, err := r.Plan(ctx, user, day, dto.SessionFilter{})
	require.NoError(t, err)
	assert.EqualValues(t, 2, all.Forgotten)
	add(`DELETE FROM dictionary WHERE user_id=$1 AND resource_name='backlog'`, user)
	add(`INSERT INTO dictionary(user_id,resource_name,highlighted_text,translated_text,context)
 SELECT $1,'many','fresh','x','' FROM generate_series(1,24)`, user)
	plan, err := r.Plan(ctx, user, day, dto.SessionFilter{ResourceName: "many"})
	require.NoError(t, err)
	assert.Len(t, plan.IDs, 15)
	assert.EqualValues(t, 15, plan.Remaining, "new words beyond the daily budget are not open today")
	add(`INSERT INTO review_log(user_id,card_id,state,study_day,direction,reviewed_at,rating,response_time_ms,stability_before,difficulty_before,elapsed_days,scheduled_days)
 SELECT $1,1,'new',$2,0,now(),3,1000,0,0,0,1 FROM generate_series(1,15)`, user, day)
	plan, err = r.Plan(ctx, user, day, dto.SessionFilter{ResourceName: "many"})
	require.NoError(t, err)
	assert.Empty(t, plan.IDs)
	assert.Zero(t, plan.Remaining)
}

func TestBuildSessionFilterClause(t *testing.T) {
	t.Run("Empty filter yields empty clause and nil args", func(t *testing.T) {
		sql, args := buildSessionFilterClause("", dto.SessionFilter{}, 2)
		assert.Empty(t, sql)
		assert.Nil(t, args)
	})

	t.Run("Resource, category, and words kind build parameterized predicates", func(t *testing.T) {
		sql, args := buildSessionFilterClause("d.", dto.SessionFilter{
			ResourceName: " yt:abc123 ",
			Category:     " Idioms ",
			ItemKind:     "words",
		}, 2)
		assert.Contains(t, sql, "AND d.resource_name = $2")
		assert.Contains(t, sql, "AND d.category = $3")
		assert.Contains(t, sql, "AND strpos(TRIM(d.highlighted_text), ' ') = 0")
		assert.Equal(t, []any{"yt:abc123", "Idioms"}, args)
	})

	t.Run("Phrases kind filters multi-word expressions", func(t *testing.T) {
		sql, args := buildSessionFilterClause("", dto.SessionFilter{
			ItemKind: "phrases",
		}, 4)
		assert.Contains(t, sql, "AND strpos(TRIM(highlighted_text), ' ') > 0")
		assert.Empty(t, args)
	})

	t.Run("Unknown kind normalizes to empty", func(t *testing.T) {
		f := dto.SessionFilter{ItemKind: "invalid"}.Normalize()
		assert.Equal(t, "", f.ItemKind)
	})
}

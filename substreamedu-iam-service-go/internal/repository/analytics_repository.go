package repository

import (
	"context"
	"encoding/json"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/substreamedu/substreamedu-iam-service/internal/model"
)

type AnalyticsRepository interface {
	RecordEvent(ctx context.Context, input model.RecordEventInput) error
	GetAnalyticsSummary(ctx context.Context, opts model.AnalyticsQueryOptions) (*model.AnalyticsSummary, error)
}

type analyticsRepository struct {
	pool *pgxpool.Pool
}

func NewAnalyticsRepository(pool *pgxpool.Pool) AnalyticsRepository {
	return &analyticsRepository{pool: pool}
}

func (r *analyticsRepository) RecordEvent(ctx context.Context, input model.RecordEventInput) error {
	props := input.Properties
	if props == nil {
		props = make(map[string]interface{})
	}
	propsJSON, err := json.Marshal(props)
	if err != nil {
		propsJSON = []byte("{}")
	}

	const query = `
		INSERT INTO analytics_events (event_name, user_id, anonymous_id, dedup_key, tz_offset_min, is_test, properties)
		VALUES ($1, $2, $3, $4, $5, $6, $7)
		ON CONFLICT (dedup_key) WHERE dedup_key IS NOT NULL DO UPDATE SET
			anonymous_id = COALESCE(analytics_events.anonymous_id, EXCLUDED.anonymous_id),
			tz_offset_min = CASE
				WHEN analytics_events.tz_offset_min = 0 AND EXCLUDED.tz_offset_min <> 0
				THEN EXCLUDED.tz_offset_min
				ELSE analytics_events.tz_offset_min
			END`

	_, err = r.pool.Exec(ctx, query,
		input.EventName,
		input.UserID,
		input.AnonymousID,
		input.DedupKey,
		input.TZOffsetMin,
		input.IsTest,
		propsJSON,
	)
	if err != nil {
		return fmt.Errorf("record analytics event: %w", err)
	}
	return nil
}

func (r *analyticsRepository) GetAnalyticsSummary(ctx context.Context, opts model.AnalyticsQueryOptions) (*model.AnalyticsSummary, error) {
	cutoverAt := opts.CutoverAt
	if cutoverAt.IsZero() {
		cutoverAt = model.AnalyticsFormulaCutoverV2
	}
	cutoverAt = cutoverAt.UTC()

	asOf := opts.AsOf
	if asOf.IsZero() {
		asOf = time.Now().UTC()
	}
	asOf = asOf.UTC()

	summary := &model.AnalyticsSummary{
		FormulaVersion:   model.AnalyticsFormulaVersionV2,
		FormulaCutoverAt: cutoverAt,
		RecentEvents:     make([]model.AnalyticsEvent, 0),
	}

	// 1. Count pre-cutover legacy rows excluded from v2 series.
	if err := r.pool.QueryRow(ctx,
		`SELECT COUNT(*) FROM analytics_events WHERE created_at < $1`,
		cutoverAt,
	).Scan(&summary.LegacyEventsExcluded); err != nil {
		return nil, fmt.Errorf("count legacy analytics events: %w", err)
	}

	// 2. Funnel & visitor stats (post-cutover, non-test, canonical actor resolution).
	const funnelQuery = `
		WITH test_users AS (
			SELECT id::text AS user_id
			FROM sse_user
			WHERE is_test = TRUE
			   OR LOWER(email) LIKE '%@example.com'
			   OR LOWER(email) LIKE '%@test.local'
			   OR LOWER(email) LIKE 'test+%@%'
			   OR LOWER(email) LIKE 'e2e+%@%'
			   OR LOWER(email) LIKE 'qa+%@%'
		),
		real_events AS (
			SELECT e.*
			FROM analytics_events e
			LEFT JOIN test_users tu ON tu.user_id = e.user_id
			WHERE e.created_at >= $1
			  AND e.created_at <= $2
			  AND e.is_test = FALSE
			  AND COALESCE(e.properties->>'isTest', 'false') <> 'true'
			  AND tu.user_id IS NULL
		),
		anon_to_user AS (
			SELECT DISTINCT ON (anonymous_id)
				anonymous_id,
				user_id
			FROM real_events
			WHERE anonymous_id IS NOT NULL AND user_id IS NOT NULL
			ORDER BY anonymous_id, created_at ASC
		),
		canonical_events AS (
			SELECT
				e.event_name,
				e.properties,
				COALESCE(e.user_id, map.user_id) AS resolved_user_id,
				COALESCE(e.user_id, map.user_id, e.anonymous_id) AS actor_id
			FROM real_events e
			LEFT JOIN anon_to_user map ON map.anonymous_id = e.anonymous_id
			WHERE COALESCE(e.user_id, map.user_id, e.anonymous_id) IS NOT NULL
		),
		real_users AS (
			SELECT u.id::text AS user_id
			FROM sse_user u
			LEFT JOIN test_users tu ON tu.user_id = u.id::text
			WHERE (u.created_at AT TIME ZONE 'UTC') >= $1
			  AND (u.created_at AT TIME ZONE 'UTC') <= $2
			  AND tu.user_id IS NULL
		),
		all_actors AS (
			SELECT actor_id, (resolved_user_id IS NOT NULL) AS is_registered FROM canonical_events
			UNION
			SELECT user_id AS actor_id, TRUE AS is_registered FROM real_users
		)
		SELECT
			(SELECT COUNT(DISTINCT actor_id) FROM all_actors) AS total_visitors,
			(SELECT COUNT(DISTINCT actor_id) FROM all_actors WHERE NOT is_registered) AS guest_only_visitors,
			(SELECT COUNT(DISTINCT actor_id) FROM canonical_events WHERE event_name = 'open_player') AS player_opened,
			(SELECT COUNT(DISTINCT actor_id) FROM canonical_events WHERE event_name = 'select_word') AS word_selected,
			(SELECT COUNT(DISTINCT actor_id) FROM canonical_events WHERE event_name = 'save_word' AND properties->>'status' = 'success') AS word_saved,
			(SELECT COUNT(*) FROM canonical_events WHERE event_name = 'save_word' AND properties->>'status' = 'guest_blocked') AS guest_saves_attempted,
			(SELECT COUNT(*) FROM canonical_events WHERE event_name = 'save_word' AND properties->>'status' IN ('attempt', 'guest_blocked')) AS save_attempts,
			(SELECT COUNT(*) FROM canonical_events WHERE event_name = 'save_word' AND properties->>'status' = 'success') AS save_confirmed,
			(SELECT COUNT(*) FROM canonical_events WHERE event_name = 'save_word' AND properties->>'status' = 'failed') AS save_failed,
			(SELECT COUNT(*) FROM canonical_events WHERE event_name = 'review_word' AND properties->>'status' = 'success') AS review_confirmed
	`

	if err := r.pool.QueryRow(ctx, funnelQuery, cutoverAt, asOf).Scan(
		&summary.Funnel.TotalVisitors,
		&summary.Cohort.GuestOnlyVisitors,
		&summary.Funnel.PlayerOpened,
		&summary.Funnel.WordSelected,
		&summary.Funnel.WordSaved,
		&summary.Funnel.GuestSavesAttempted,
		&summary.Cohort.SaveAttempts,
		&summary.Cohort.SaveConfirmed,
		&summary.Cohort.SaveFailed,
		&summary.Cohort.ReviewConfirmed,
	); err != nil {
		return nil, fmt.Errorf("query funnel analytics: %w", err)
	}

	// 3. Registered cohort activation (24h), first full cycle (7d), D1/D7/D30 retention, and weekly active recall.
	const cohortQuery = `
		WITH test_users AS (
			SELECT id::text AS user_id
			FROM sse_user
			WHERE is_test = TRUE
			   OR LOWER(email) LIKE '%@example.com'
			   OR LOWER(email) LIKE '%@test.local'
			   OR LOWER(email) LIKE 'test+%@%'
			   OR LOWER(email) LIKE 'e2e+%@%'
			   OR LOWER(email) LIKE 'qa+%@%'
		),
		real_events AS (
			SELECT e.*
			FROM analytics_events e
			LEFT JOIN test_users tu ON tu.user_id = e.user_id
			WHERE e.created_at >= $1
			  AND e.created_at <= $2
			  AND e.is_test = FALSE
			  AND COALESCE(e.properties->>'isTest', 'false') <> 'true'
			  AND e.user_id IS NOT NULL
			  AND tu.user_id IS NULL
		),
		cohort_users AS (
			SELECT
				u.id::text AS user_id,
				(u.created_at AT TIME ZONE 'UTC') AS signup_ts,
				COALESCE(
					(SELECT e.tz_offset_min
					 FROM real_events e
					 WHERE e.user_id = u.id::text
					   AND e.tz_offset_min <> 0
					 ORDER BY e.created_at ASC
					 LIMIT 1),
					0
				) AS tz_offset_min
			FROM sse_user u
			LEFT JOIN test_users tu ON tu.user_id = u.id::text
			WHERE (u.created_at AT TIME ZONE 'UTC') >= $1
			  AND (u.created_at AT TIME ZONE 'UTC') <= $2
			  AND tu.user_id IS NULL
		),
		cohort_dates AS (
			SELECT
				user_id,
				signup_ts,
				tz_offset_min,
				((signup_ts AT TIME ZONE 'UTC') + make_interval(mins => tz_offset_min))::date AS signup_local_date,
				(($2::timestamptz AT TIME ZONE 'UTC') + make_interval(mins => tz_offset_min))::date AS as_of_local_date
			FROM cohort_users
		),
		confirmed_saves AS (
			SELECT
				e.user_id,
				e.created_at,
				((e.created_at AT TIME ZONE 'UTC') + make_interval(mins => COALESCE(NULLIF(e.tz_offset_min, 0), cu.tz_offset_min, 0)))::date AS event_local_date
			FROM real_events e
			JOIN cohort_dates cu ON cu.user_id = e.user_id
			WHERE e.event_name = 'save_word'
			  AND e.properties->>'status' = 'success'
			  AND e.created_at >= cu.signup_ts
		),
		confirmed_reviews AS (
			SELECT
				e.user_id,
				e.created_at,
				((e.created_at AT TIME ZONE 'UTC') + make_interval(mins => COALESCE(NULLIF(e.tz_offset_min, 0), cu.tz_offset_min, 0)))::date AS event_local_date
			FROM real_events e
			JOIN cohort_dates cu ON cu.user_id = e.user_id
			WHERE e.event_name = 'review_word'
			  AND e.properties->>'status' = 'success'
			  AND e.created_at >= cu.signup_ts
		),
		learning_actions AS (
			SELECT user_id, event_local_date FROM confirmed_saves
			UNION ALL
			SELECT user_id, event_local_date FROM confirmed_reviews
		),
		per_user AS (
			SELECT
				cu.user_id,
				(cu.signup_ts <= $2::timestamptz - INTERVAL '24 hours') AS mature_24h,
				EXISTS (
					SELECT 1 FROM confirmed_saves s
					WHERE s.user_id = cu.user_id
					  AND s.created_at <= cu.signup_ts + INTERVAL '24 hours'
				) AS activated_24h,
				(cu.signup_ts <= $2::timestamptz - INTERVAL '7 days') AS mature_7d,
				EXISTS (
					SELECT 1
					FROM confirmed_saves s
					JOIN confirmed_reviews r
					  ON r.user_id = s.user_id
					 AND r.created_at > s.created_at
					 AND r.event_local_date > s.event_local_date
					WHERE s.user_id = cu.user_id
					  AND s.created_at <= cu.signup_ts + INTERVAL '7 days'
					  AND r.created_at <= cu.signup_ts + INTERVAL '7 days'
				) AS full_cycle_7d,
				(cu.as_of_local_date >= cu.signup_local_date + 1) AS mature_d1,
				EXISTS (
					SELECT 1 FROM learning_actions la
					WHERE la.user_id = cu.user_id
					  AND la.event_local_date = cu.signup_local_date + 1
				) AS retained_d1,
				(cu.as_of_local_date >= cu.signup_local_date + 7) AS mature_d7,
				EXISTS (
					SELECT 1 FROM learning_actions la
					WHERE la.user_id = cu.user_id
					  AND la.event_local_date = cu.signup_local_date + 7
				) AS retained_d7,
				(cu.as_of_local_date >= cu.signup_local_date + 30) AS mature_d30,
				EXISTS (
					SELECT 1 FROM learning_actions la
					WHERE la.user_id = cu.user_id
					  AND la.event_local_date = cu.signup_local_date + 30
				) AS retained_d30
			FROM cohort_dates cu
		),
		weekly_recall AS (
			SELECT COUNT(DISTINCT r.user_id) AS cnt
			FROM real_events r
			JOIN real_events s
			  ON s.user_id = r.user_id
			 AND s.event_name = 'save_word'
			 AND s.properties->>'status' = 'success'
			 AND s.created_at < r.created_at
			 AND ((s.created_at AT TIME ZONE 'UTC') + make_interval(mins => COALESCE(NULLIF(s.tz_offset_min, 0), r.tz_offset_min, 0)))::date
			   < ((r.created_at AT TIME ZONE 'UTC') + make_interval(mins => r.tz_offset_min))::date
			WHERE r.event_name = 'review_word'
			  AND r.properties->>'status' = 'success'
			  AND r.created_at >= $2::timestamptz - INTERVAL '7 days'
			  AND r.created_at <= $2::timestamptz
		)
		SELECT
			COUNT(*) AS registered_users,
			COUNT(*) FILTER (WHERE mature_24h) AS act24_den,
			COUNT(*) FILTER (WHERE mature_24h AND activated_24h) AS act24_num,
			COUNT(*) FILTER (WHERE mature_7d) AS cycle7_den,
			COUNT(*) FILTER (WHERE mature_7d AND full_cycle_7d) AS cycle7_num,
			COUNT(*) FILTER (WHERE mature_d1) AS d1_den,
			COUNT(*) FILTER (WHERE mature_d1 AND retained_d1) AS d1_num,
			COUNT(*) FILTER (WHERE mature_d7) AS d7_den,
			COUNT(*) FILTER (WHERE mature_d7 AND retained_d7) AS d7_num,
			COUNT(*) FILTER (WHERE mature_d30) AS d30_den,
			COUNT(*) FILTER (WHERE mature_d30 AND retained_d30) AS d30_num,
			(SELECT cnt FROM weekly_recall) AS weekly_active_recall_users
		FROM per_user
	`

	var (
		registeredUsers   int64
		act24Den, act24   int64
		cycle7Den, cycle7 int64
		d1Den, d1         int64
		d7Den, d7         int64
		d30Den, d30       int64
		weeklyRecall      int64
	)

	if err := r.pool.QueryRow(ctx, cohortQuery, cutoverAt, asOf).Scan(
		&registeredUsers,
		&act24Den, &act24,
		&cycle7Den, &cycle7,
		&d1Den, &d1,
		&d7Den, &d7,
		&d30Den, &d30,
		&weeklyRecall,
	); err != nil {
		return nil, fmt.Errorf("query cohort analytics: %w", err)
	}

	summary.Cohort.RegisteredUsers = registeredUsers
	summary.Cohort.Activation24h = model.NewMetricRate(act24, act24Den)
	summary.Cohort.FirstFullCycle7d = model.NewMetricRate(cycle7, cycle7Den)
	summary.Cohort.RetentionD1 = model.NewMetricRate(d1, d1Den)
	summary.Cohort.RetentionD7 = model.NewMetricRate(d7, d7Den)
	summary.Cohort.RetentionD30 = model.NewMetricRate(d30, d30Den)
	summary.Cohort.WeeklyActiveRecallUsers = weeklyRecall

	summary.Funnel.Signups = registeredUsers
	summary.Funnel.ReturnD2 = d1
	summary.Funnel.ActivationRate = model.NewMetricRate(summary.Funnel.WordSelected, summary.Funnel.TotalVisitors).Rate
	summary.Funnel.RegisteredActivationRate = summary.Cohort.Activation24h.Rate
	summary.Funnel.FirstFullCycleRate = summary.Cohort.FirstFullCycle7d.Rate

	// 4. Fetch last 50 post-cutover non-test events.
	const recentQuery = `
		SELECT e.id, e.event_name, e.user_id, e.anonymous_id, e.dedup_key, e.tz_offset_min, e.is_test, e.properties, e.created_at
		FROM analytics_events e
		WHERE e.created_at >= $1
		  AND e.created_at <= $2
		  AND e.is_test = FALSE
		ORDER BY e.created_at DESC
		LIMIT 50`

	rows, err := r.pool.Query(ctx, recentQuery, cutoverAt, asOf)
	if err == nil {
		defer rows.Close()
		for rows.Next() {
			var ev model.AnalyticsEvent
			var propsBytes []byte
			if err := rows.Scan(
				&ev.ID,
				&ev.EventName,
				&ev.UserID,
				&ev.AnonymousID,
				&ev.DedupKey,
				&ev.TZOffsetMin,
				&ev.IsTest,
				&propsBytes,
				&ev.CreatedAt,
			); err == nil {
				if len(propsBytes) > 0 {
					_ = json.Unmarshal(propsBytes, &ev.Properties)
				}
				summary.RecentEvents = append(summary.RecentEvents, ev)
			}
		}
	}

	return summary, nil
}

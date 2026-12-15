package repository

import (
	"context"
	"fmt"
	"os"
	"path/filepath"
	"sort"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/substreamedu/substreamedu-iam-service/internal/model"
)

// Run against a disposable PostgreSQL instance by setting IAM_TEST_PG_URL
// (e.g. postgres://postgres:postgres@127.0.0.1:5432/postgres?sslmode=disable).
// Each run creates and drops its own isolated schema.
func setupAnalyticsTestDB(t *testing.T) (*pgxpool.Pool, func()) {
	t.Helper()
	dsn := os.Getenv("IAM_TEST_PG_URL")
	if dsn == "" {
		t.Skip("set IAM_TEST_PG_URL to run PostgreSQL cohort analytics tests")
	}

	ctx, cancel := context.WithTimeout(context.Background(), 25*time.Second)
	defer cancel()

	cfg, err := pgxpool.ParseConfig(dsn)
	if err != nil {
		t.Fatalf("parse pg dsn: %v", err)
	}
	schema := "analytics_test_" + uuid.New().String()[:8]
	cfg.ConnConfig.RuntimeParams["search_path"] = schema + ",public"

	pool, err := pgxpool.NewWithConfig(ctx, cfg)
	if err != nil {
		t.Fatalf("connect pg: %v", err)
	}

	exec := func(sql string, args ...any) {
		t.Helper()
		if _, err := pool.Exec(ctx, sql, args...); err != nil {
			t.Fatalf("exec %q: %v", sql, err)
		}
	}

	exec("CREATE SCHEMA " + schema)
	cleanup := func() {
		dropCtx, dropCancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer dropCancel()
		_, _ = pool.Exec(dropCtx, "DROP SCHEMA IF EXISTS "+schema+" CASCADE")
		pool.Close()
	}

	files, err := filepath.Glob("migrations/*.up.sql")
	if err != nil {
		cleanup()
		t.Fatalf("glob migrations: %v", err)
	}
	sort.Strings(files)
	for _, f := range files {
		data, err := os.ReadFile(f)
		if err != nil {
			cleanup()
			t.Fatalf("read migration %s: %v", f, err)
		}
		exec(string(data))
	}

	// Verify 000007 down/up round-trip.
	for _, f := range []string{
		"migrations/000007_analytics_v2_cohort.down.sql",
		"migrations/000007_analytics_v2_cohort.up.sql",
	} {
		data, err := os.ReadFile(f)
		if err != nil {
			cleanup()
			t.Fatalf("read %s: %v", f, err)
		}
		exec(string(data))
	}

	return pool, cleanup
}

func insertTestUser(t *testing.T, pool *pgxpool.Pool, email string, createdAt time.Time, isTest bool) string {
	t.Helper()
	id := uuid.New()
	_, err := pool.Exec(context.Background(),
		`INSERT INTO sse_user (id, email, is_active, is_premium, role, created_at, is_test)
		 VALUES ($1, $2, true, false, 'USER', $3, $4)`,
		id, email, createdAt.UTC(), isTest,
	)
	if err != nil {
		t.Fatalf("insert user %s: %v", email, err)
	}
	return id.String()
}

func insertTestEvent(
	t *testing.T,
	pool *pgxpool.Pool,
	eventName string,
	userID *string,
	anonID *string,
	dedupKey *string,
	tzOffset int16,
	isTest bool,
	propsJSON string,
	createdAt time.Time,
) {
	t.Helper()
	_, err := pool.Exec(context.Background(),
		`INSERT INTO analytics_events (event_name, user_id, anonymous_id, dedup_key, tz_offset_min, is_test, properties, created_at)
		 VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8)
		 ON CONFLICT (dedup_key) WHERE dedup_key IS NOT NULL DO NOTHING`,
		eventName, userID, anonID, dedupKey, tzOffset, isTest, propsJSON, createdAt.UTC(),
	)
	if err != nil {
		t.Fatalf("insert event %s: %v", eventName, err)
	}
}

func strPtr(s string) *string { return &s }

func TestAnalyticsRepository_EmptyCohortReturnsNilRates(t *testing.T) {
	pool, cleanup := setupAnalyticsTestDB(t)
	defer cleanup()

	repo := NewAnalyticsRepository(pool)
	cutover := time.Date(2026, 12, 15, 0, 0, 0, 0, time.UTC)
	asOf := cutover.Add(10 * 24 * time.Hour)

	summary, err := repo.GetAnalyticsSummary(context.Background(), model.AnalyticsQueryOptions{
		CutoverAt: cutover,
		AsOf:      asOf,
	})
	if err != nil {
		t.Fatalf("GetAnalyticsSummary: %v", err)
	}

	if summary.FormulaVersion != model.AnalyticsFormulaVersionV2 {
		t.Errorf("expected formulaVersion %s, got %s", model.AnalyticsFormulaVersionV2, summary.FormulaVersion)
	}
	if summary.Funnel.ActivationRate != nil {
		t.Errorf("expected nil ActivationRate for empty cohort, got %v", *summary.Funnel.ActivationRate)
	}
	if summary.Funnel.RegisteredActivationRate != nil {
		t.Errorf("expected nil RegisteredActivationRate for empty cohort, got %v", *summary.Funnel.RegisteredActivationRate)
	}
	if summary.Cohort.Activation24h.Rate != nil || summary.Cohort.FirstFullCycle7d.Rate != nil {
		t.Errorf("expected nil rates for empty cohort, got act=%v cycle=%v", summary.Cohort.Activation24h.Rate, summary.Cohort.FirstFullCycle7d.Rate)
	}
	if summary.Cohort.RetentionD1.Rate != nil || summary.Cohort.RetentionD7.Rate != nil || summary.Cohort.RetentionD30.Rate != nil {
		t.Errorf("expected nil retention rates for empty cohort")
	}
}

func TestAnalyticsRepository_ReferenceCohortAndEdgeCases(t *testing.T) {
	pool, cleanup := setupAnalyticsTestDB(t)
	defer cleanup()

	repo := NewAnalyticsRepository(pool)
	cutover := time.Date(2026, 12, 15, 0, 0, 0, 0, time.UTC)
	signupBase := cutover.Add(12 * time.Hour) // 2026-12-15 12:00 UTC
	asOf := signupBase.Add(8 * 24 * time.Hour)

	// 5 pre-cutover legacy events that MUST be excluded from v2 calculations.
	for i := 0; i < 5; i++ {
		insertTestEvent(t, pool, "select_word", nil, strPtr(fmt.Sprintf("legacy_anon_%d", i)), nil, 0, false, `{"source":"video"}`, cutover.Add(-time.Hour))
	}

	// 2 test accounts that MUST be excluded from all metrics.
	testUserFlag := insertTestUser(t, pool, "qa_real@substreamedu.app", signupBase, true)
	testUserEmail := insertTestUser(t, pool, "e2e+bot@example.com", signupBase, false)
	insertTestEvent(t, pool, "save_word", &testUserFlag, nil, nil, 0, false, `{"status":"success"}`, signupBase.Add(time.Hour))
	insertTestEvent(t, pool, "save_word", &testUserEmail, nil, nil, 0, false, `{"status":"success"}`, signupBase.Add(time.Hour))
	insertTestEvent(t, pool, "review_word", &testUserEmail, nil, nil, 0, false, `{"status":"success"}`, signupBase.Add(30*time.Hour))

	// Reference cohort: 10 real registered users.
	users := make([]string, 10)
	for i := 0; i < 10; i++ {
		users[i] = insertTestUser(t, pool, fmt.Sprintf("learner%d@substreamedu.app", i+1), signupBase, false)
		anon := fmt.Sprintf("anon_reg_%d", i+1)
		// Pre-signup guest activity + post-signup canonical signup (same browser -> single actor).
		insertTestEvent(t, pool, "open_player", nil, &anon, nil, 0, false, `{"source":"youtube"}`, signupBase.Add(-10*time.Minute))
		insertTestEvent(t, pool, "signup", &users[i], &anon, strPtr("signup:"+users[i]), 0, false, `{"method":"google"}`, signupBase)
		// Repeat login on second device attempting duplicate signup -> deduplicated.
		insertTestEvent(t, pool, "signup", &users[i], strPtr(fmt.Sprintf("anon_device2_%d", i+1)), strPtr("signup:"+users[i]), 0, false, `{"method":"google"}`, signupBase.Add(48*time.Hour))
	}

	// 4 of 10 users complete a confirmed first save within 24h.
	for i := 0; i < 4; i++ {
		dedup := fmt.Sprintf("evt:save_first_%d", i)
		insertTestEvent(t, pool, "save_word", &users[i], nil, &dedup, 0, false, `{"status":"success","source":"video"}`, signupBase.Add(2*time.Hour))
		// Exact duplicate retry must be ignored.
		insertTestEvent(t, pool, "save_word", &users[i], nil, &dedup, 0, false, `{"status":"success","source":"video"}`, signupBase.Add(2*time.Hour+5*time.Second))
	}

	// User 4 (5th user) only had a failed save + attempt, never confirmed -> NOT activated.
	insertTestEvent(t, pool, "save_word", &users[4], nil, nil, 0, false, `{"status":"attempt"}`, signupBase.Add(time.Hour))
	insertTestEvent(t, pool, "save_word", &users[4], nil, nil, 0, false, `{"status":"failed"}`, signupBase.Add(time.Hour+time.Second))

	// 2 of the 4 activated users complete a confirmed review on a LATER local day within 7d -> Full Cycle = 2/10 = 20%.
	for i := 0; i < 2; i++ {
		rid := fmt.Sprintf("review:%s:rev-%d:success", users[i], i)
		insertTestEvent(t, pool, "review_word", &users[i], nil, &rid, 0, false, `{"status":"success","rating":3}`, signupBase.Add(26*time.Hour))
	}
	// User 2 reviews on the SAME local day as save -> MUST NOT count as full cycle!
	insertTestEvent(t, pool, "review_word", &users[2], nil, nil, 0, false, `{"status":"success","rating":3}`, signupBase.Add(4*time.Hour))

	// 30 additional guest-only visitors (never signed up).
	for i := 0; i < 30; i++ {
		g := fmt.Sprintf("anon_guest_only_%d", i+1)
		insertTestEvent(t, pool, "open_player", nil, &g, nil, 0, false, `{"source":"demo"}`, signupBase.Add(time.Hour))
		insertTestEvent(t, pool, "select_word", nil, &g, nil, 0, false, `{"isSingleWord":true}`, signupBase.Add(time.Hour+time.Minute))
		insertTestEvent(t, pool, "save_word", nil, &g, nil, 0, false, `{"status":"guest_blocked"}`, signupBase.Add(time.Hour+2*time.Minute))
	}

	summary, err := repo.GetAnalyticsSummary(context.Background(), model.AnalyticsQueryOptions{
		CutoverAt: cutover,
		AsOf:      asOf,
	})
	if err != nil {
		t.Fatalf("GetAnalyticsSummary: %v", err)
	}

	if summary.LegacyEventsExcluded != 5 {
		t.Errorf("expected LegacyEventsExcluded=5, got %d", summary.LegacyEventsExcluded)
	}
	if summary.Cohort.RegisteredUsers != 10 {
		t.Errorf("expected RegisteredUsers=10, got %d", summary.Cohort.RegisteredUsers)
	}
	if summary.Cohort.GuestOnlyVisitors != 30 {
		t.Errorf("expected GuestOnlyVisitors=30, got %d", summary.Cohort.GuestOnlyVisitors)
	}
	if summary.Funnel.TotalVisitors != 40 {
		t.Errorf("expected TotalVisitors=40 (10 registered + 30 guests, no double count), got %d", summary.Funnel.TotalVisitors)
	}
	if summary.Cohort.Activation24h.Numerator != 4 || summary.Cohort.Activation24h.Denominator != 10 {
		t.Errorf("expected Activation24h 4/10, got %d/%d", summary.Cohort.Activation24h.Numerator, summary.Cohort.Activation24h.Denominator)
	}
	if summary.Cohort.Activation24h.Rate == nil || *summary.Cohort.Activation24h.Rate != 40.0 {
		t.Errorf("expected Activation24h rate 40.0%%, got %v", summary.Cohort.Activation24h.Rate)
	}
	if summary.Funnel.RegisteredActivationRate == nil || *summary.Funnel.RegisteredActivationRate != 40.0 {
		t.Errorf("expected Funnel.RegisteredActivationRate 40.0%%, got %v", summary.Funnel.RegisteredActivationRate)
	}
	if summary.Cohort.FirstFullCycle7d.Numerator != 2 || summary.Cohort.FirstFullCycle7d.Denominator != 10 {
		t.Errorf("expected FirstFullCycle7d 2/10, got %d/%d", summary.Cohort.FirstFullCycle7d.Numerator, summary.Cohort.FirstFullCycle7d.Denominator)
	}
	if summary.Cohort.FirstFullCycle7d.Rate == nil || *summary.Cohort.FirstFullCycle7d.Rate != 20.0 {
		t.Errorf("expected FirstFullCycle7d rate 20.0%%, got %v", summary.Cohort.FirstFullCycle7d.Rate)
	}
	if summary.Cohort.RetentionD30.Denominator != 0 || summary.Cohort.RetentionD30.Rate != nil {
		t.Errorf("expected immature RetentionD30 to have denominator 0 and nil rate, got %+v", summary.Cohort.RetentionD30)
	}
	if summary.Cohort.WeeklyActiveRecallUsers != 2 {
		t.Errorf("expected WeeklyActiveRecallUsers=2, got %d", summary.Cohort.WeeklyActiveRecallUsers)
	}
	if summary.Cohort.SaveConfirmed != 4 {
		t.Errorf("expected SaveConfirmed=4 (deduped), got %d", summary.Cohort.SaveConfirmed)
	}
	if summary.Cohort.SaveFailed != 1 {
		t.Errorf("expected SaveFailed=1, got %d", summary.Cohort.SaveFailed)
	}
}

func TestAnalyticsRepository_MidnightCrossoverAndLearningActionRetention(t *testing.T) {
	pool, cleanup := setupAnalyticsTestDB(t)
	defer cleanup()

	repo := NewAnalyticsRepository(pool)
	cutover := time.Date(2026, 12, 15, 0, 0, 0, 0, time.UTC)

	// User A (UTC+2, +120m): signs up at 2026-12-15 21:30 UTC (23:30 local -> Dec 15).
	// Does confirmed save at 2026-12-15 22:15 UTC (00:15 local -> Dec 16 = D1!).
	userA := insertTestUser(t, pool, "kyiv@substreamedu.app", time.Date(2026, 12, 15, 21, 30, 0, 0, time.UTC), false)
	insertTestEvent(t, pool, "signup", &userA, nil, strPtr("signup:"+userA), 120, false, `{"method":"otp"}`, time.Date(2026, 12, 15, 21, 30, 0, 0, time.UTC))
	insertTestEvent(t, pool, "save_word", &userA, nil, nil, 120, false, `{"status":"success"}`, time.Date(2026, 12, 15, 22, 15, 0, 0, time.UTC))

	// User B (UTC-5, -300m): signs up at 2026-12-16 01:00 UTC (20:00 local -> Dec 15).
	// Saves at 2026-12-16 03:00 UTC (22:00 local -> still Dec 15 = D0).
	// On Dec 16 local (D1), ONLY opens player (page open is NOT a learning action -> NOT D1 retained!).
	userB := insertTestUser(t, pool, "ny@substreamedu.app", time.Date(2026, 12, 16, 1, 0, 0, 0, time.UTC), false)
	insertTestEvent(t, pool, "signup", &userB, nil, strPtr("signup:"+userB), -300, false, `{"method":"otp"}`, time.Date(2026, 12, 16, 1, 0, 0, 0, time.UTC))
	insertTestEvent(t, pool, "save_word", &userB, nil, nil, -300, false, `{"status":"success"}`, time.Date(2026, 12, 16, 3, 0, 0, 0, time.UTC))
	insertTestEvent(t, pool, "open_player", &userB, nil, nil, -300, false, `{"source":"youtube"}`, time.Date(2026, 12, 16, 18, 0, 0, 0, time.UTC))

	// Evaluate at 2026-12-17 12:00 UTC (both users are past local Dec 16 -> both mature for D1).
	asOf := time.Date(2026, 12, 17, 12, 0, 0, 0, time.UTC)

	summary, err := repo.GetAnalyticsSummary(context.Background(), model.AnalyticsQueryOptions{
		CutoverAt: cutover,
		AsOf:      asOf,
	})
	if err != nil {
		t.Fatalf("GetAnalyticsSummary: %v", err)
	}

	if summary.Cohort.RetentionD1.Denominator != 2 || summary.Cohort.RetentionD1.Numerator != 1 {
		t.Fatalf("expected RetentionD1 1/2 (UTC+2 midnight crossover counts, UTC-5 page-open-only excluded), got %d/%d",
			summary.Cohort.RetentionD1.Numerator, summary.Cohort.RetentionD1.Denominator)
	}
	if summary.Cohort.RetentionD1.Rate == nil || *summary.Cohort.RetentionD1.Rate != 50.0 {
		t.Errorf("expected RetentionD1 rate 50.0%%, got %v", summary.Cohort.RetentionD1.Rate)
	}
}

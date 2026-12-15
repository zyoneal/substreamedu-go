package model

import (
	"math"
	"time"
)

const (
	// AnalyticsFormulaVersionV2 identifies the cohort-based analytics formulas introduced in P0-04.
	AnalyticsFormulaVersionV2 = "v2_cohort"
)

// AnalyticsFormulaCutoverV2 marks the date when v2 cohort formulas took effect.
// Pre-cutover events are never silently merged into v2 cohort series.
var AnalyticsFormulaCutoverV2 = time.Date(2026, 12, 15, 0, 0, 0, 0, time.UTC)

type AnalyticsEvent struct {
	ID          int64                  `json:"id" db:"id"`
	EventName   string                 `json:"eventName" db:"event_name"`
	UserID      *string                `json:"userId,omitempty" db:"user_id"`
	AnonymousID *string                `json:"anonymousId,omitempty" db:"anonymous_id"`
	DedupKey    *string                `json:"dedupKey,omitempty" db:"dedup_key"`
	TZOffsetMin int16                  `json:"timezoneOffsetMin" db:"tz_offset_min"`
	IsTest      bool                   `json:"isTest,omitempty" db:"is_test"`
	Properties  map[string]interface{} `json:"properties" db:"properties"`
	CreatedAt   time.Time              `json:"createdAt" db:"created_at"`
}

// RecordEventInput holds validated telemetry fields for persistence.
type RecordEventInput struct {
	UserID      *string
	AnonymousID *string
	DedupKey    *string
	Properties  map[string]interface{}
	EventName   string
	TZOffsetMin int16
	IsTest      bool
}

// AnalyticsQueryOptions configures the cutover and evaluation timestamps for cohort analytics.
type AnalyticsQueryOptions struct {
	CutoverAt time.Time
	AsOf      time.Time
}

// MetricRate represents a ratio whose Rate is nil when Denominator == 0 ("No data").
type MetricRate struct {
	Rate        *float64 `json:"rate"`
	Numerator   int64    `json:"numerator"`
	Denominator int64    `json:"denominator"`
}

// NewMetricRate computes a percentage rate rounded to one decimal place, or nil when denominator is zero.
func NewMetricRate(numerator, denominator int64) MetricRate {
	if denominator <= 0 {
		return MetricRate{
			Numerator:   numerator,
			Denominator: 0,
			Rate:        nil,
		}
	}
	pct := math.Round((float64(numerator)/float64(denominator))*1000.0) / 10.0
	return MetricRate{
		Numerator:   numerator,
		Denominator: denominator,
		Rate:        &pct,
	}
}

// CohortMetrics aggregates v2 registered cohort activation, full-cycle, and retention metrics.
type CohortMetrics struct {
	Activation24h           MetricRate `json:"activation24h"`
	FirstFullCycle7d        MetricRate `json:"firstFullCycle7d"`
	RetentionD1             MetricRate `json:"retentionD1"`
	RetentionD7             MetricRate `json:"retentionD7"`
	RetentionD30            MetricRate `json:"retentionD30"`
	RegisteredUsers         int64      `json:"registeredUsers"`
	GuestOnlyVisitors       int64      `json:"guestOnlyVisitors"`
	SaveAttempts            int64      `json:"saveAttempts"`
	SaveConfirmed           int64      `json:"saveConfirmed"`
	SaveFailed              int64      `json:"saveFailed"`
	ReviewConfirmed         int64      `json:"reviewConfirmed"`
	WeeklyActiveRecallUsers int64      `json:"weeklyActiveRecallUsers"`
}

type FunnelStats struct {
	TotalVisitors            int64    `json:"totalVisitors"`
	PlayerOpened             int64    `json:"playerOpened"`
	WordSelected             int64    `json:"wordSelected"`
	WordSaved                int64    `json:"wordSaved"`
	GuestSavesAttempted      int64    `json:"guestSavesAttempted"`
	Signups                  int64    `json:"signups"`
	ReturnD2                 int64    `json:"returnD2"`
	ActivationRate           *float64 `json:"activationRate"`
	RegisteredActivationRate *float64 `json:"registeredActivationRate"`
	FirstFullCycleRate       *float64 `json:"firstFullCycleRate"`
}

type AnalyticsSummary struct {
	FormulaVersion       string           `json:"formulaVersion"`
	FormulaCutoverAt     time.Time        `json:"formulaCutoverAt"`
	LegacyEventsExcluded int64            `json:"legacyEventsExcluded"`
	Funnel               FunnelStats      `json:"funnel"`
	Cohort               CohortMetrics    `json:"cohort"`
	RecentEvents         []AnalyticsEvent `json:"recentEvents"`
}

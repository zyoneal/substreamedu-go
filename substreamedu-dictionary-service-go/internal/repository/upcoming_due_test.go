package repository

import (
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
)

func TestBucketUpcomingDueDates(t *testing.T) {
	kyiv, err := time.LoadLocation("Europe/Kyiv")
	if err != nil {
		kyiv = time.FixedZone("EET", 2*3600)
	}
	dueCutoff := time.Date(2026, 12, 9, 23, 59, 59, 999999999, kyiv)

	t.Run("buckets today and +1..+6 days accurately and ignores out-of-range dates", func(t *testing.T) {
		dates := []time.Time{
			// Same day as cutoff -> ignored (already counted in dueToday)
			time.Date(2026, 12, 9, 10, 0, 0, 0, kyiv),
			// +1 day (UTC 22:30 on Dec 9 == Kyiv 00:30 on Dec 10)
			time.Date(2026, 12, 9, 22, 30, 0, 0, time.UTC),
			// +1 day afternoon
			time.Date(2026, 12, 10, 15, 0, 0, 0, kyiv),
			// +3 days
			time.Date(2026, 12, 12, 8, 0, 0, 0, kyiv),
			// +6 days (last valid bucket)
			time.Date(2026, 12, 15, 23, 59, 0, 0, kyiv),
			// +7 days -> out of range, ignored
			time.Date(2026, 12, 16, 0, 5, 0, 0, kyiv),
		}

		got := BucketUpcomingDueDates(dates, dueCutoff, 14)
		assert.Equal(t, []int64{14, 2, 0, 1, 0, 0, 1}, got)
	})

	t.Run("clamps negative dueToday to zero and handles empty slice", func(t *testing.T) {
		got := BucketUpcomingDueDates(nil, dueCutoff, -3)
		assert.Equal(t, []int64{0, 0, 0, 0, 0, 0, 0}, got)
	})
}

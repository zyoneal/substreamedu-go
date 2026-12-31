package service

import (
	"bytes"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/repository"
	"go.uber.org/zap"
	"go.uber.org/zap/zapcore"
)

// checkStreakDays runs on the migrated schema of TestReviewSyncPostgres.
func checkStreakDays(t *testing.T, db *pgxpool.Pool) {
	// PostgreSQL knows neither name, as production did not know Europe/Kiev.
	for _, loc := range []*time.Location{
		time.FixedZone("Old/Kyiv", 2*3600),
		time.FixedZone("Old/Kathmandu", 5*3600+45*60),
	} {
		t.Run(loc.String(), func(t *testing.T) {
			user := uuid.New()
			now := time.Now().In(loc)
			midnight := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, loc)
			for _, at := range []time.Time{
				midnight,                   // today
				midnight.Add(-time.Second), // yesterday
				midnight.AddDate(0, 0, -1), // yesterday
				midnight.AddDate(0, 0, -2).Add(-time.Second), // a day was missed in between
			} {
				_, err := db.Exec(t.Context(), `INSERT INTO review_log (user_id, card_id, reviewed_at, rating, response_time_ms,
					stability_before, difficulty_before, elapsed_days, scheduled_days, state)
					VALUES ($1, 1, $2, 3, 800, 0, 0, 0, 0, 'review')`, user, at.UTC())
				require.NoError(t, err)
			}

			s := &VocabularyService{repo: repository.NewDictionaryRepository(db), logger: zap.NewNop()}
			stats, err := s.GetDictionaryStats(t.Context(), user, loc)
			require.NoError(t, err)
			assert.Equal(t, 2, stats.StreakDays)
			assert.True(t, stats.ReviewedToday)
			assert.True(t, stats.WeekDays[(int(now.Weekday())+6)%7])
		})
	}

	t.Run("a failed query is logged", func(t *testing.T) {
		closed, err := pgxpool.New(t.Context(), db.Config().ConnString())
		require.NoError(t, err)
		closed.Close()
		var log bytes.Buffer
		core := zapcore.NewCore(zapcore.NewJSONEncoder(zap.NewProductionEncoderConfig()), zapcore.AddSync(&log), zap.ErrorLevel)
		s := &VocabularyService{repo: repository.NewDictionaryRepository(closed), logger: zap.New(core)}
		_, _, _, err = s.CalculateStreakInfo(t.Context(), uuid.New(), time.UTC)
		require.Error(t, err)
		assert.Contains(t, log.String(), "Failed to load review dates for the streak")
	})
}

package repository_test

import (
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/stretchr/testify/require"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/repository"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/service"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/service/fsrs"
	"go.uber.org/zap"
)

func init() { repository.CheckLearningDue = checkLearningDue }

// A forgotten word comes back ten minutes later wherever the learner lives.
func checkLearningDue(t *testing.T, dsn string) {
	ctx := t.Context()
	db, err := pgxpool.New(ctx, dsn)
	require.NoError(t, err)
	defer db.Close()
	logger := zap.NewNop()
	words := repository.NewDictionaryRepository(db)
	learning := service.NewLearningService(words, service.NewOutboxService(repository.NewOutboxRepository(db), logger),
		fsrs.NewEngine(fsrs.RealClock{}), db, nil, nil, logger)

	for _, zone := range []string{"Pacific/Kiritimati", "UTC", "Pacific/Pago_Pago"} { // UTC+14, UTC, UTC-11
		for _, before := range []string{"NULL", "NOW() + interval '14 hours'", "NOW() - interval '11 hours'"} { // as older versions wrote it
			t.Run(zone+" "+before, func(t *testing.T) {
				loc, err := time.LoadLocation(zone)
				require.NoError(t, err)
				user := uuid.New()
				var id int64
				require.NoError(t, db.QueryRow(ctx, `INSERT INTO dictionary
					(user_id, resource_name, highlighted_text, translated_text, transcription, context, status, learning_due)
					VALUES ($1, 'book', 'rain', 'rain', '', 'rain', 'learning', `+before+`) RETURNING id`, user).Scan(&id))

				_, err = learning.ReviewCardWithUserAndLocation(ctx, user, id, "forgot", 900, loc)
				require.NoError(t, err)

				var minutes float64
				var date time.Time
				require.NoError(t, db.QueryRow(ctx, `SELECT EXTRACT(EPOCH FROM learning_due - NOW()::timestamp)::float8 / 60, last_reviewed
					FROM dictionary WHERE id = $1`, id).Scan(&minutes, &date))
				require.InDelta(t, 10, minutes, 1)
				require.Equal(t, time.Now().In(loc).Format(time.DateOnly), date.Format(time.DateOnly), "the day stays the learner's own")

				// After midnight the word is offered only when its ten minutes are over.
				tomorrow := time.Now().In(loc).AddDate(0, 0, 1)
				midnight := time.Date(tomorrow.Year(), tomorrow.Month(), tomorrow.Day(), 0, 0, 0, 0, loc)
				due := func() int {
					found, err := words.FindDueWordsSorted(ctx, user, midnight, midnight.Add(24*time.Hour-1), 10)
					require.NoError(t, err)
					return len(found)
				}
				require.Zero(t, due())
				_, err = db.Exec(ctx, `UPDATE dictionary SET learning_due = learning_due - interval '11 minutes' WHERE id = $1`, id)
				require.NoError(t, err)
				require.Equal(t, 1, due())
			})
		}
	}
}

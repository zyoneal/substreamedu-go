package repository

import (
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

// checkWordLevels runs on a migrated database (TestMigrationsOnEmptyDatabase). The expected level of
// every row is the one that levelOf in DictionaryPage/city/plan.ts gives it.
func checkWordLevels(t *testing.T, dsn string) {
	t.Helper()
	db, err := pgxpool.New(t.Context(), dsn)
	require.NoError(t, err)
	defer db.Close()

	user, review := uuid.New(), "review"
	learning, fresh := "learning", "new"
	for i, card := range []struct {
		status      *string
		repetitions int
		cardType    int
	}{
		{&fresh, 0, 0},    // new
		{nil, 0, 0},       // new: the column may be empty
		{&learning, 0, 0}, // learning
		{&review, 4, 0},   // learning
		{&review, 5, 0},   // mastered
		{&review, 9, 0},   // mastered
		{&learning, 5, 0}, // mastered: forgotten once, the repetitions stay
		{&review, 9, 1},   // the second card of a word is not another word
	} {
		_, err := db.Exec(t.Context(), `
			INSERT INTO dictionary (user_id, resource_name, highlighted_text, translated_text, status, repetition_level, card_type)
			VALUES ($1, 'test', 'word ' || $2::int, 'слово', $3, $4, $5)`, user, i, card.status, card.repetitions, card.cardType)
		require.NoError(t, err)
	}

	stats, err := NewDictionaryRepository(db).GetDictionaryStats(t.Context(), user, time.Now())
	require.NoError(t, err)
	assert.EqualValues(t, 7, stats.TotalWords)
	assert.EqualValues(t, 2, stats.NewWords)
	assert.EqualValues(t, 2, stats.LearningWords)
	assert.EqualValues(t, 3, stats.TotalWords-stats.NewWords-stats.LearningWords, "mastered")
}

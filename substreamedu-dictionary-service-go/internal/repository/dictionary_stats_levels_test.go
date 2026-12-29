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
	t.Run("daily plan", func(t *testing.T) { checkDuePlan(t, db) })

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
		{&learning, 5, 0}, // relearning even with five earlier successes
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
	assert.EqualValues(t, 3, stats.LearningWords)
	assert.EqualValues(t, 2, stats.TotalWords-stats.NewWords-stats.LearningWords, "mastered")

	// A teacher sees the same numbers for this learner.
	teacher := uuid.New()
	groups, sets := NewGroupRepository(db), NewWordSetRepository(db)
	group, err := groups.CreateGroup(t.Context(), teacher, "teacher@example.com", "Class", "", "B1")
	require.NoError(t, err)
	_, _, err = groups.JoinByInviteCode(t.Context(), user, "student@example.com", group.InviteCode)
	require.NoError(t, err)
	detail, err := groups.GetGroupDetail(t.Context(), group.ID, teacher)
	require.NoError(t, err)
	require.Len(t, detail.Members, 2)
	student := detail.Members[1]
	require.Equal(t, user, student.UserID)
	assert.EqualValues(t, stats.TotalWords, student.TotalWords)
	assert.EqualValues(t, stats.LearningWords, student.LearningWords)
	assert.EqualValues(t, 2, student.MasteredWords)

	_, err = sets.CreateWordSet(t.Context(), group.ID, teacher, "Words", nil, []WordSetItemInput{{Text: "Word 0"}, {Text: "word 3"}, {Text: "word 4"}, {Text: "word 7"}})
	require.NoError(t, err)
	listed, err := sets.ListGroupWordSets(t.Context(), group.ID, teacher)
	require.NoError(t, err)
	require.Len(t, listed, 1)
	require.Len(t, listed[0].Items, 4)
	for i, want := range []struct{ saved, mastered int }{{1, 0}, {1, 0}, {1, 1}, {0, 0}} {
		item := listed[0].Items[i]
		assert.Equal(t, want.saved, item.AdoptedCount, item.Text)
		assert.Equal(t, want.mastered, item.MasteredCount, item.Text)
	}
}

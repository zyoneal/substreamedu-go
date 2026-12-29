// Package repository reads and writes the dictionary database.
package repository

import (
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/dto"
)

// checkAdoptedWords runs on a migrated database (TestMigrationsOnEmptyDatabase). A student adds the
// words of a class, and every list of the dictionary can still be read. Words added before the fix
// have no transcription at all.
func checkAdoptedWords(t *testing.T, dsn string) {
	t.Helper()
	ctx := t.Context()
	db, err := pgxpool.New(ctx, dsn)
	require.NoError(t, err)
	defer db.Close()

	teacher, student := uuid.New(), uuid.New()
	groups, sets, words := NewGroupRepository(db), NewWordSetRepository(db), NewDictionaryRepository(db)
	group, err := groups.CreateGroup(ctx, teacher, "teacher@example.com", "Class", "", "B1")
	require.NoError(t, err)
	_, _, err = groups.JoinByInviteCode(ctx, student, "student@example.com", group.InviteCode)
	require.NoError(t, err)
	set, err := sets.CreateWordSet(ctx, group.ID, teacher, "Words", nil, []WordSetItemInput{{Text: "wander", Translation: "блукати"}, {Text: "resilient"}})
	require.NoError(t, err)
	adopted, err := sets.AdoptWordSet(ctx, set.ID, student)
	require.NoError(t, err)
	require.Equal(t, 2, adopted.AdoptedCount)

	var empty int
	require.NoError(t, db.QueryRow(ctx, `SELECT COUNT(*) FROM dictionary WHERE user_id = $1 AND transcription IS NULL`, student).Scan(&empty))
	assert.Zero(t, empty, "adopted words are complete")

	_, err = db.Exec(ctx, `UPDATE dictionary SET transcription = NULL WHERE user_id = $1`, student)
	require.NoError(t, err)
	count := func(name string, want, got int, err error) {
		t.Helper()
		if assert.NoError(t, err, name) {
			assert.Equal(t, want, got, name)
		}
	}
	all, err := words.FindAllLexemes(ctx, student)
	count("all", 2, len(all), err)
	page, _, err := words.FindAllLexemesPaginated(ctx, student, 0, 10)
	count("page", 2, len(page), err)
	list, err := words.FindLexemesByResource(ctx, student, adopted.ResourceName)
	count("collection", 2, len(list), err)
	list, _, err = words.FindLexemesByResourcePaginated(ctx, student, adopted.ResourceName, 0, 10)
	count("page of a collection", 2, len(list), err)
	list, err = words.FindUncategorizedLexemes(ctx, student, 10)
	count("without a category", 2, len(list), err)
	list, _, err = words.FindLexemesByCategoryPaginated(ctx, student, "", 0, 10)
	count("page without a category", 2, len(list), err)
	list, err = words.FindNewRecognitionCards(ctx, student, 10)
	count("new cards", 2, len(list), err)
	list, err = words.FindRandomNewWordsFiltered(ctx, student, 10, dto.SessionFilter{})
	count("random new words", 3, len(list), err)
	_, err = db.Exec(ctx, `UPDATE dictionary SET note = 'a note', definition = 'a definition' WHERE user_id = $1`, student)
	require.NoError(t, err)
	random, err := words.FindRandomWord(ctx, student)
	if assert.NoError(t, err, "random word") {
		assert.Equal(t, "a note", random.Note)
		assert.Equal(t, "a definition", random.Definition)
	}
	_, err = words.FindExistingLexeme(ctx, student, "wander", adopted.ResourceName, 0)
	assert.NoError(t, err, "one word")

	var id int64
	require.NoError(t, db.QueryRow(ctx, `UPDATE dictionary SET category = 'Travel' WHERE user_id = $1 AND highlighted_text = 'wander' AND card_type=0 RETURNING id`, student).Scan(&id))
	list, _, err = words.FindLexemesByCategoryPaginated(ctx, student, "Travel", 0, 10)
	count("page of a category", 1, len(list), err)
	_, err = words.FindByID(ctx, id)
	assert.NoError(t, err, "by id")
	tx, err := db.Begin(ctx)
	require.NoError(t, err)
	_, err = FindReviewCard(ctx, tx, student, id)
	assert.NoError(t, err, "card for a review")
	require.NoError(t, tx.Rollback(ctx))
	today := time.Now().UTC().Truncate(24 * time.Hour)
	_, err = db.Exec(ctx, `UPDATE dictionary SET status = 'review', last_reviewed = $2, next_repetition_date = $2 WHERE id = $1`, id, today.AddDate(0, 0, -2))
	require.NoError(t, err)
	list, err = words.FindDueWordsSorted(ctx, student, today, today.AddDate(0, 0, 1), 10)
	count("due", 1, len(list), err)
	_, err = db.Exec(ctx, `UPDATE dictionary SET next_repetition_date = CURRENT_DATE + 1 WHERE id = $1`, id)
	require.NoError(t, err)
	list, err = words.FindUnlockedNewProductionCards(ctx, student, 10)
	count("new production cards", 1, len(list), err)
}

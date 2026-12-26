package repository_test

import (
	"testing"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/stretchr/testify/require"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/dto"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/repository"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/service"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/service/fsrs"
	"go.uber.org/zap"
)

func init() { repository.CheckWordEdit = checkWordEdit }

// An edit cannot take away a translation, but a word that never had one is still edited.
func checkWordEdit(t *testing.T, dsn string) {
	ctx := t.Context()
	db, err := pgxpool.New(ctx, dsn)
	require.NoError(t, err)
	defer db.Close()
	logger := zap.NewNop()
	words := repository.NewDictionaryRepository(db)
	learning := service.NewLearningService(words, service.NewOutboxService(repository.NewOutboxRepository(db), logger),
		fsrs.NewEngine(fsrs.RealClock{}), db, nil, nil, logger)
	vocabulary := service.NewVocabularyService(words, learning, nil, nil, logger)
	user := uuid.New()
	add := func(word, translation string) (id int64) {
		require.NoError(t, db.QueryRow(ctx, `INSERT INTO dictionary
			(user_id, resource_name, highlighted_text, translated_text, transcription, context, status)
			VALUES ($1, 'book', $2, $3, '', '', 'new') RETURNING id`, user, word, translation).Scan(&id))
		return id
	}

	rain, bare := add("rain", "дощ"), add("resilient", "")
	_, err = vocabulary.UpdateWord(ctx, user, rain, dto.UpdateWordRequestDto{TranslatedText: "  ", Note: "lost"})
	require.ErrorIs(t, err, service.ErrTranslationErased)
	card, err := words.FindByID(ctx, rain)
	require.NoError(t, err)
	require.Equal(t, "дощ", card.Translation)
	require.Empty(t, card.Note)

	_, err = vocabulary.UpdateWord(ctx, user, rain, dto.UpdateWordRequestDto{TranslatedText: "злива"})
	require.NoError(t, err)
	_, err = vocabulary.UpdateWord(ctx, user, bare, dto.UpdateWordRequestDto{Note: "from class"})
	require.NoError(t, err)
}

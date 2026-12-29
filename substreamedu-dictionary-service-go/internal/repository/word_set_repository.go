package repository

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/model"
)

var (
	ErrWordSetNotFound  = errors.New("word set not found")
	ErrWordSetForbidden = errors.New("forbidden")
	ErrWordSetEmpty     = errors.New("word set must contain at least one word")
)

type WordSetItemInput struct {
	Text        string `json:"text"`
	Translation string `json:"translation"`
	Context     string `json:"context"`
	Definition  string `json:"definition"`
	CEFR        string `json:"cefr"`
}

type WordSetRepository interface {
	ListGroupWordSets(ctx context.Context, groupID, requesterID uuid.UUID) ([]model.WordSet, error)
	CreateWordSet(ctx context.Context, groupID, ownerID uuid.UUID, title string, sourceLessonID *uuid.UUID, items []WordSetItemInput) (*model.WordSet, error)
	AddWordToGroupWordSet(ctx context.Context, groupID, ownerID uuid.UUID, wordSetTitle string, item WordSetItemInput) (*model.AddGroupWordResult, error)
	DeleteWordSet(ctx context.Context, groupID, wordSetID, ownerID uuid.UUID) error
	AdoptWordSet(ctx context.Context, wordSetID, userID uuid.UUID) (*model.AdoptWordSetResult, error)
}

type pgWordSetRepository struct {
	pool *pgxpool.Pool
}

func NewWordSetRepository(pool *pgxpool.Pool) WordSetRepository {
	return &pgWordSetRepository{pool: pool}
}

type lessonVocabExtract struct {
	Vocabulary []struct {
		Word       string `json:"word"`
		Definition string `json:"definition"`
		Context    string `json:"context"`
		CEFR       string `json:"cefr"`
	} `json:"vocabulary"`
}

func (r *pgWordSetRepository) CreateWordSet(ctx context.Context, groupID, ownerID uuid.UUID, title string, sourceLessonID *uuid.UUID, items []WordSetItemInput) (*model.WordSet, error) {
	var actualOwner uuid.UUID
	err := r.pool.QueryRow(ctx, `SELECT owner_id FROM learning_groups WHERE id = $1`, groupID).Scan(&actualOwner)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrGroupNotFound
		}
		return nil, err
	}
	if actualOwner != ownerID {
		return nil, ErrGroupForbidden
	}

	resolvedTitle := strings.TrimSpace(title)
	resolvedItems := make([]WordSetItemInput, 0, len(items))

	if sourceLessonID != nil {
		var lessonOwner *uuid.UUID
		var lessonTitle string
		var contentJSON []byte
		err := r.pool.QueryRow(ctx, `SELECT user_id, title, content FROM lessons WHERE id = $1`, *sourceLessonID).Scan(&lessonOwner, &lessonTitle, &contentJSON)
		if err != nil {
			if errors.Is(err, pgx.ErrNoRows) {
				return nil, ErrLessonNotFound
			}
			return nil, err
		}
		if lessonOwner != nil && *lessonOwner != ownerID {
			return nil, ErrGroupForbidden
		}
		if resolvedTitle == "" {
			resolvedTitle = lessonTitle
		}
		if len(items) == 0 {
			var parsed lessonVocabExtract
			if err := json.Unmarshal(contentJSON, &parsed); err == nil {
				for _, v := range parsed.Vocabulary {
					w := strings.TrimSpace(v.Word)
					if w == "" {
						continue
					}
					resolvedItems = append(resolvedItems, WordSetItemInput{
						Text:       w,
						Definition: strings.TrimSpace(v.Definition),
						Context:    strings.TrimSpace(v.Context),
						CEFR:       strings.TrimSpace(strings.ToUpper(v.CEFR)),
					})
				}
			}
		}
	}

	for _, it := range items {
		t := strings.TrimSpace(it.Text)
		if t == "" {
			continue
		}
		resolvedItems = append(resolvedItems, WordSetItemInput{
			Text:        t,
			Translation: strings.TrimSpace(it.Translation),
			Context:     strings.TrimSpace(it.Context),
			Definition:  strings.TrimSpace(it.Definition),
			CEFR:        strings.TrimSpace(strings.ToUpper(it.CEFR)),
		})
	}

	if len(resolvedItems) == 0 {
		return nil, ErrWordSetEmpty
	}
	if len(resolvedItems) > 100 {
		resolvedItems = resolvedItems[:100]
	}
	if resolvedTitle == "" {
		resolvedTitle = "Class vocabulary"
	}

	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}

	var ws model.WordSet
	err = tx.QueryRow(ctx, `
		INSERT INTO word_sets (group_id, owner_id, title, source_lesson_id)
		VALUES ($1, $2, $3, $4)
		RETURNING id, group_id, owner_id, title, source_lesson_id, created_at
	`, groupID, ownerID, resolvedTitle, sourceLessonID).Scan(
		&ws.ID, &ws.GroupID, &ws.OwnerID, &ws.Title, &ws.SourceLessonID, &ws.CreatedAt,
	)
	if err != nil {
		_ = tx.Rollback(ctx)
		return nil, err
	}

	ws.Items = make([]model.WordSetItem, 0, len(resolvedItems))
	for idx, it := range resolvedItems {
		var saved model.WordSetItem
		err = tx.QueryRow(ctx, `
			INSERT INTO word_set_items (word_set_id, text, translation, context, definition, cefr, position)
			VALUES ($1, $2, $3, $4, $5, $6, $7)
			RETURNING id, word_set_id, text, translation, context, definition, cefr, position
		`, ws.ID, it.Text, it.Translation, it.Context, it.Definition, it.CEFR, idx).Scan(
			&saved.ID, &saved.WordSetID, &saved.Text, &saved.Translation,
			&saved.Context, &saved.Definition, &saved.CEFR, &saved.Position,
		)
		if err != nil {
			_ = tx.Rollback(ctx)
			return nil, err
		}
		ws.Items = append(ws.Items, saved)
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return &ws, nil
}

func (r *pgWordSetRepository) ListGroupWordSets(ctx context.Context, groupID, requesterID uuid.UUID) ([]model.WordSet, error) {
	var myRole string
	err := r.pool.QueryRow(ctx, `SELECT role FROM group_members WHERE group_id = $1 AND user_id = $2`, groupID, requesterID).Scan(&myRole)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			var exists bool
			if eErr := r.pool.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM learning_groups WHERE id = $1)`, groupID).Scan(&exists); eErr == nil && exists {
				return nil, ErrGroupForbidden
			}
			return nil, ErrGroupNotFound
		}
		return nil, err
	}

	rows, err := r.pool.Query(ctx, `
		SELECT id, group_id, owner_id, title, source_lesson_id, created_at
		FROM word_sets
		WHERE group_id = $1
		ORDER BY created_at DESC
	`, groupID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	sets := make([]model.WordSet, 0)
	setIDs := make([]uuid.UUID, 0)
	indexByID := make(map[uuid.UUID]int)
	for rows.Next() {
		var ws model.WordSet
		if err := rows.Scan(&ws.ID, &ws.GroupID, &ws.OwnerID, &ws.Title, &ws.SourceLessonID, &ws.CreatedAt); err != nil {
			return nil, err
		}
		ws.Items = make([]model.WordSetItem, 0)
		indexByID[ws.ID] = len(sets)
		setIDs = append(setIDs, ws.ID)
		sets = append(sets, ws)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	if len(sets) == 0 {
		return sets, nil
	}

	itemRows, err := r.pool.Query(ctx, `
		SELECT id, word_set_id, text, translation, context, definition, cefr, position
		FROM word_set_items
		WHERE word_set_id = ANY($1)
		ORDER BY word_set_id, position ASC
	`, setIDs)
	if err != nil {
		return nil, err
	}
	defer itemRows.Close()

	allTexts := make([]string, 0)
	seenTexts := make(map[string]bool)
	for itemRows.Next() {
		var it model.WordSetItem
		if err := itemRows.Scan(&it.ID, &it.WordSetID, &it.Text, &it.Translation, &it.Context, &it.Definition, &it.CEFR, &it.Position); err != nil {
			return nil, err
		}
		if idx, ok := indexByID[it.WordSetID]; ok {
			sets[idx].Items = append(sets[idx].Items, it)
		}
		lower := strings.ToLower(strings.TrimSpace(it.Text))
		if lower != "" && !seenTexts[lower] {
			seenTexts[lower] = true
			allTexts = append(allTexts, lower)
		}
	}
	if err := itemRows.Err(); err != nil {
		return nil, err
	}

	// Teacher-only per-word class mastery & struggle analytics
	if myRole == model.GroupRoleTeacher && len(allTexts) > 0 {
		type wordTelemetry struct {
			adopted    int
			mastered   int
			struggling int
		}
		statsByWord := make(map[string]wordTelemetry)
		statRows, err := r.pool.Query(ctx, `
			WITH group_students AS (
				SELECT user_id FROM group_members WHERE group_id = $1 AND role = 'student'
			)
			SELECT
				LOWER(TRIM(d.highlighted_text)) AS norm_word,
				COUNT(DISTINCT d.user_id) AS adopted_count,
				COUNT(DISTINCT d.user_id) FILTER (WHERE d.status NOT IN ('new','learning') AND (d.status = 'mastered' OR COALESCE(d.repetition_level, 0) >= $3)) AS mastered_count,
				COUNT(DISTINCT d.user_id) FILTER (WHERE d.lapses >= 2 OR d.hard_count >= 2) AS struggling_count
			FROM dictionary d
			WHERE d.card_type = 0
			  AND d.user_id IN (SELECT user_id FROM group_students)
			  AND LOWER(TRIM(d.highlighted_text)) = ANY($2)
			GROUP BY LOWER(TRIM(d.highlighted_text))
		`, groupID, allTexts, masteredRepetitions)
		if err == nil {
			defer statRows.Close()
			for statRows.Next() {
				var norm string
				var wt wordTelemetry
				if scanErr := statRows.Scan(&norm, &wt.adopted, &wt.mastered, &wt.struggling); scanErr == nil {
					statsByWord[norm] = wt
				}
			}
		}

		for i := range sets {
			for j := range sets[i].Items {
				norm := strings.ToLower(strings.TrimSpace(sets[i].Items[j].Text))
				if wt, ok := statsByWord[norm]; ok {
					sets[i].Items[j].AdoptedCount = wt.adopted
					sets[i].Items[j].MasteredCount = wt.mastered
					sets[i].Items[j].StrugglingCount = wt.struggling
				}
			}
		}
	}

	return sets, nil
}

func (r *pgWordSetRepository) DeleteWordSet(ctx context.Context, groupID, wordSetID, ownerID uuid.UUID) error {
	var actualOwner uuid.UUID
	err := r.pool.QueryRow(ctx, `SELECT owner_id FROM learning_groups WHERE id = $1`, groupID).Scan(&actualOwner)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return ErrGroupNotFound
		}
		return err
	}
	if actualOwner != ownerID {
		return ErrGroupForbidden
	}

	tag, err := r.pool.Exec(ctx, `DELETE FROM word_sets WHERE id = $1 AND group_id = $2`, wordSetID, groupID)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrWordSetNotFound
	}
	return nil
}

func (r *pgWordSetRepository) AdoptWordSet(ctx context.Context, wordSetID, userID uuid.UUID) (*model.AdoptWordSetResult, error) {
	var groupName string
	err := r.pool.QueryRow(ctx, `
		SELECT g.name
		FROM word_sets ws
		INNER JOIN learning_groups g ON g.id = ws.group_id
		INNER JOIN group_members gm ON gm.group_id = ws.group_id AND gm.user_id = $2
		WHERE ws.id = $1
	`, wordSetID, userID).Scan(&groupName)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			var exists bool
			if eErr := r.pool.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM word_sets WHERE id = $1)`, wordSetID).Scan(&exists); eErr == nil && exists {
				return nil, ErrWordSetForbidden
			}
			return nil, ErrWordSetNotFound
		}
		return nil, err
	}

	resourceName := fmt.Sprintf("Class: %s", groupName)
	if len(resourceName) > 250 {
		resourceName = resourceName[:250]
	}

	rows, err := r.pool.Query(ctx, `
		SELECT text, translation, context, definition
		FROM word_set_items
		WHERE word_set_id = $1
		ORDER BY position ASC
	`, wordSetID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	type itemRow struct {
		text, translation, context, definition string
	}
	items := make([]itemRow, 0)
	for rows.Next() {
		var it itemRow
		if err := rows.Scan(&it.text, &it.translation, &it.context, &it.definition); err != nil {
			return nil, err
		}
		items = append(items, it)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}

	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}

	adopted := 0
	skipped := 0
	for _, it := range items {
		var exists bool
		err := tx.QueryRow(ctx, `
			SELECT EXISTS(
				SELECT 1 FROM dictionary
				WHERE user_id = $1 AND card_type = 0 AND LOWER(TRIM(highlighted_text)) = LOWER(TRIM($2))
			)
		`, userID, it.text).Scan(&exists)
		if err != nil {
			_ = tx.Rollback(ctx)
			return nil, err
		}
		if exists {
			skipped++
			continue
		}

		translated := it.translation
		if translated == "" {
			translated = it.definition
		}
		_, err = tx.Exec(ctx, `
			WITH primary_card AS (INSERT INTO dictionary (
				user_id, resource_name, highlighted_text, translated_text, context, definition,
				transcription, status, card_type, ease_factor
			)
			VALUES ($1, $2, $3, $4, $5, $6, '', 'new', 0, 2.5) RETURNING *)
   INSERT INTO dictionary (user_id,resource_name,highlighted_text,translated_text,context,definition,transcription,status,card_type,ease_factor,recognition_id)
   SELECT user_id,resource_name,highlighted_text,translated_text,context,definition,'','new',1,2.5,id
   FROM primary_card WHERE trim(translated_text)<>''
		`, userID, resourceName, it.text, translated, it.context, it.definition)
		if err != nil {
			_ = tx.Rollback(ctx)
			return nil, err
		}
		adopted++
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}

	return &model.AdoptWordSetResult{
		WordSetID:    wordSetID,
		ResourceName: resourceName,
		AdoptedCount: adopted,
		SkippedCount: skipped,
	}, nil
}

func (r *pgWordSetRepository) AddWordToGroupWordSet(ctx context.Context, groupID, ownerID uuid.UUID, wordSetTitle string, item WordSetItemInput) (*model.AddGroupWordResult, error) {
	var actualOwner uuid.UUID
	err := r.pool.QueryRow(ctx, `SELECT owner_id FROM learning_groups WHERE id = $1`, groupID).Scan(&actualOwner)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrGroupNotFound
		}
		return nil, err
	}
	if actualOwner != ownerID {
		return nil, ErrGroupForbidden
	}

	text := strings.TrimSpace(item.Text)
	if text == "" {
		return nil, ErrWordSetEmpty
	}

	resolvedTitle := strings.TrimSpace(wordSetTitle)
	if resolvedTitle == "" {
		resolvedTitle = "Video Lesson Words"
	}
	if len([]rune(resolvedTitle)) > 160 {
		resolvedTitle = string([]rune(resolvedTitle)[:160])
	}

	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}

	var wordSetID uuid.UUID
	var existingTitle string
	err = tx.QueryRow(ctx, `
		SELECT id, title
		FROM word_sets
		WHERE group_id = $1 AND LOWER(TRIM(title)) = LOWER(TRIM($2))
		ORDER BY created_at DESC
		LIMIT 1
	`, groupID, resolvedTitle).Scan(&wordSetID, &existingTitle)
	if err != nil {
		if !errors.Is(err, pgx.ErrNoRows) {
			_ = tx.Rollback(ctx)
			return nil, err
		}
		err = tx.QueryRow(ctx, `
			INSERT INTO word_sets (group_id, owner_id, title)
			VALUES ($1, $2, $3)
			RETURNING id, title
		`, groupID, ownerID, resolvedTitle).Scan(&wordSetID, &existingTitle)
		if err != nil {
			_ = tx.Rollback(ctx)
			return nil, err
		}
	}

	var existing model.WordSetItem
	err = tx.QueryRow(ctx, `
		SELECT id, word_set_id, text, translation, context, definition, cefr, position
		FROM word_set_items
		WHERE word_set_id = $1 AND LOWER(TRIM(text)) = LOWER(TRIM($2))
		LIMIT 1
	`, wordSetID, text).Scan(
		&existing.ID,
		&existing.WordSetID,
		&existing.Text,
		&existing.Translation,
		&existing.Context,
		&existing.Definition,
		&existing.CEFR,
		&existing.Position,
	)
	if err == nil {
		if commitErr := tx.Commit(ctx); commitErr != nil {
			return nil, commitErr
		}
		return &model.AddGroupWordResult{
			WordSetID:     wordSetID,
			WordSetTitle:  existingTitle,
			Item:          existing,
			AlreadyExists: true,
		}, nil
	}
	if !errors.Is(err, pgx.ErrNoRows) {
		_ = tx.Rollback(ctx)
		return nil, err
	}

	var nextPos int
	if err := tx.QueryRow(ctx, `SELECT COALESCE(MAX(position), -1) + 1 FROM word_set_items WHERE word_set_id = $1`, wordSetID).Scan(&nextPos); err != nil {
		_ = tx.Rollback(ctx)
		return nil, err
	}

	var created model.WordSetItem
	err = tx.QueryRow(ctx, `
		INSERT INTO word_set_items (word_set_id, text, translation, context, definition, cefr, position)
		VALUES ($1, $2, $3, $4, $5, $6, $7)
		RETURNING id, word_set_id, text, translation, context, definition, cefr, position
	`,
		wordSetID,
		text,
		strings.TrimSpace(item.Translation),
		strings.TrimSpace(item.Context),
		strings.TrimSpace(item.Definition),
		strings.TrimSpace(strings.ToUpper(item.CEFR)),
		nextPos,
	).Scan(
		&created.ID,
		&created.WordSetID,
		&created.Text,
		&created.Translation,
		&created.Context,
		&created.Definition,
		&created.CEFR,
		&created.Position,
	)
	if err != nil {
		_ = tx.Rollback(ctx)
		return nil, err
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}

	return &model.AddGroupWordResult{
		WordSetID:     wordSetID,
		WordSetTitle:  existingTitle,
		Item:          created,
		AlreadyExists: false,
	}, nil
}

package repository

import (
	"context"

	"github.com/google/uuid"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/dto"
)

// Match spelling exactly. A different capitalization can represent a proper noun.
const encounterQuery = `
	SELECT resource_name, created_on, context, translated_text
	FROM (
		SELECT DISTINCT ON (resource_name) resource_name, created_on,
		       COALESCE(context, '') AS context, COALESCE(translated_text, '') AS translated_text
		FROM dictionary
		WHERE user_id = $1 AND card_type = 0 AND highlighted_text = $2
		ORDER BY resource_name, created_on DESC, id DESC
	) sources
	ORDER BY created_on DESC, resource_name
	LIMIT 20`

func (r *DictionaryRepository) Encounters(ctx context.Context, userID uuid.UUID, term string) ([]dto.Encounter, error) {
	rows, err := r.db.Query(ctx, encounterQuery, userID, term)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	result := make([]dto.Encounter, 0)
	for rows.Next() {
		var e dto.Encounter
		if err := rows.Scan(&e.Source, &e.CreatedAt, &e.Context, &e.Translation); err != nil {
			return nil, err
		}
		result = append(result, e)
	}
	return result, rows.Err()
}

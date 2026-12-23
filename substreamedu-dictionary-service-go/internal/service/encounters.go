package service

import (
	"context"

	"github.com/google/uuid"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/dto"
)

func (s *VocabularyService) Encounters(ctx context.Context, userID uuid.UUID, term string) ([]dto.Encounter, error) {
	return s.repo.Encounters(ctx, userID, term)
}

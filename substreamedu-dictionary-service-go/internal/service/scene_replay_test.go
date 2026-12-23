package service

import (
	"testing"

	"github.com/substreamedu/substreamedu-dictionary-service/internal/model"
)

func TestSceneReplayMetadata(t *testing.T) {
	s := &LearningService{}
	zero := 0
	card := model.Dictionary{TimestampSec: &zero, SourceUrl: "https://example.org/movie.mp4"}
	got := s.mapCardToDto(&card)
	if got.TimestampSec == nil || *got.TimestampSec != 0 || got.SourceUrl != card.SourceUrl {
		t.Fatal("lost scene metadata")
	}
	if s.mapCardToDto(&model.Dictionary{}).TimestampSec != nil {
		t.Fatal("invented a timestamp")
	}
}

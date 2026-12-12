package model

import (
	"time"

	"github.com/google/uuid"
)

type WordSetItem struct {
	ID              uuid.UUID `json:"id"`
	WordSetID       uuid.UUID `json:"wordSetId"`
	Text            string    `json:"text"`
	Translation     string    `json:"translation"`
	Context         string    `json:"context"`
	Definition      string    `json:"definition"`
	CEFR            string    `json:"cefr"`
	Position        int       `json:"position"`
	AdoptedCount    int       `json:"adoptedCount,omitempty"`
	MasteredCount   int       `json:"masteredCount,omitempty"`
	StrugglingCount int       `json:"strugglingCount,omitempty"`
}

type WordSet struct {
	ID             uuid.UUID     `json:"id"`
	GroupID        uuid.UUID     `json:"groupId"`
	OwnerID        uuid.UUID     `json:"ownerId"`
	Title          string        `json:"title"`
	SourceLessonID *uuid.UUID    `json:"sourceLessonId,omitempty"`
	CreatedAt      time.Time     `json:"createdAt"`
	Items          []WordSetItem `json:"items"`
}

type AdoptWordSetResult struct {
	WordSetID    uuid.UUID `json:"wordSetId"`
	ResourceName string    `json:"resourceName"`
	AdoptedCount int       `json:"adoptedCount"`
	SkippedCount int       `json:"skippedCount"`
}

type AddGroupWordResult struct {
	WordSetID     uuid.UUID   `json:"wordSetId"`
	WordSetTitle  string      `json:"wordSetTitle"`
	Item          WordSetItem `json:"item"`
	AlreadyExists bool        `json:"alreadyExists"`
}

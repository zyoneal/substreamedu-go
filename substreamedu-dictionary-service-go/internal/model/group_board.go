package model

import (
	"encoding/json"
	"time"

	"github.com/google/uuid"
)

type GroupBoard struct {
	GroupID   uuid.UUID       `json:"groupId"`
	Scene     json.RawMessage `json:"scene"`
	Version   int64           `json:"version"`
	UpdatedBy *uuid.UUID      `json:"updatedBy,omitempty"`
	UpdatedAt *time.Time      `json:"updatedAt,omitempty"`
	CanEdit   bool            `json:"canEdit"`
}

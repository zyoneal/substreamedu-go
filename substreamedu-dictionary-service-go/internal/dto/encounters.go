package dto

import "time"

type Encounter struct {
	Source      string    `json:"source"`
	CreatedAt   time.Time `json:"createdAt"`
	Context     string    `json:"context"`
	Translation string    `json:"translation"`
}

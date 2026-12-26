package model

import (
	"time"

	"github.com/google/uuid"
)

const (
	AttemptStatusNotStarted = "not_started"
	AttemptStatusOpened     = "opened"
	AttemptStatusCompleted  = "completed"
)

type AssignmentAttemptSummary struct {
	UserID      uuid.UUID  `json:"userId"`
	Email       string     `json:"email"`
	DisplayName string     `json:"displayName,omitempty"`
	Status      string     `json:"status"`
	Score       *int       `json:"score,omitempty"`
	MaxScore    *int       `json:"maxScore,omitempty"`
	OpenedAt    *time.Time `json:"openedAt,omitempty"`
	CompletedAt *time.Time `json:"completedAt,omitempty"`
}

type QuestionResult struct {
	Kind     string `json:"kind"`
	Prompt   string `json:"prompt"`
	Answered int    `json:"answered"`
	Correct  int    `json:"correct"`
}

type AssignmentItem struct {
	QuestionResults []QuestionResult           `json:"questionResults,omitempty"`
	ID              uuid.UUID                  `json:"id"`
	GroupID         uuid.UUID                  `json:"groupId"`
	GroupName       string                     `json:"groupName,omitempty"`
	LessonID        uuid.UUID                  `json:"lessonId"`
	ShareToken      string                     `json:"shareToken"`
	Title           string                     `json:"title"`
	TargetLevel     string                     `json:"targetLevel"`
	MediaSource     string                     `json:"mediaSource"`
	Instructions    string                     `json:"instructions"`
	DueAt           *time.Time                 `json:"dueAt,omitempty"`
	CreatedAt       time.Time                  `json:"createdAt"`
	CompletedCount  int                        `json:"completedCount,omitempty"`
	OpenedCount     int                        `json:"openedCount,omitempty"`
	TotalStudents   int                        `json:"totalStudents,omitempty"`
	MyAttempt       *AssignmentAttemptSummary  `json:"myAttempt,omitempty"`
	Attempts        []AssignmentAttemptSummary `json:"attempts,omitempty"`
}

type SubmitAssignmentResult struct {
	AssignmentID uuid.UUID `json:"assignmentId"`
	Status       string    `json:"status"`
	Score        int       `json:"score"`
	MaxScore     int       `json:"maxScore"`
	CompletedAt  time.Time `json:"completedAt"`
}

type StudentAttempt struct {
	Feedback     string     `json:"feedback,omitempty"`
	AssignmentID uuid.UUID  `json:"assignmentId"`
	LessonID     uuid.UUID  `json:"lessonId"`
	GroupName    string     `json:"groupName"`
	Status       string     `json:"status"`
	Score        int        `json:"score"`
	MaxScore     int        `json:"maxScore"`
	CompletedAt  *time.Time `json:"completedAt,omitempty"`
	Answers      struct {
		Comprehension map[string]int    `json:"comprehension"`
		Grammar       map[string]string `json:"grammar"`
	} `json:"answers"`
}

package model

import (
	"time"

	"github.com/google/uuid"
)

const (
	GroupRoleTeacher = "teacher"
	GroupRoleStudent = "student"
)

type LearningGroup struct {
	ID          uuid.UUID `json:"id"`
	OwnerID     uuid.UUID `json:"ownerId"`
	OwnerEmail  string    `json:"ownerEmail"`
	Name         string    `json:"name"`
	Description  string    `json:"description"`
	TargetLevel  string    `json:"targetLevel"`
	MeetingURL   string    `json:"meetingUrl,omitempty"`
	ScheduleNote string    `json:"scheduleNote,omitempty"`
	InviteCode   string    `json:"inviteCode,omitempty"`
	MyRole      string    `json:"myRole,omitempty"`
	MemberCount int       `json:"memberCount"`
	LessonCount int       `json:"lessonCount"`
	CreatedAt   time.Time `json:"createdAt"`
	UpdatedAt   time.Time `json:"updatedAt"`
}

type GroupMemberProgress struct {
	UserID           uuid.UUID  `json:"userId"`
	Email            string     `json:"email"`
	DisplayName      string     `json:"displayName,omitempty"`
	AvatarURL        string     `json:"avatarUrl,omitempty"`
	Role             string     `json:"role"`
	JoinedAt         time.Time  `json:"joinedAt"`
	TotalWords       int        `json:"totalWords"`
	MasteredWords    int        `json:"masteredWords"`
	LearningWords    int        `json:"learningWords"`
	ReviewsLast7Days int        `json:"reviewsLast7Days"`
	OverdueCount     int        `json:"overdueCount"`
	IsAtRisk         bool       `json:"isAtRisk"`
	LastActiveAt     *time.Time `json:"lastActiveAt,omitempty"`
}

type GroupLessonItem struct {
	LessonID    uuid.UUID `json:"lessonId"`
	ShareToken  string    `json:"shareToken"`
	Title       string    `json:"title"`
	TargetLevel string    `json:"targetLevel"`
	MediaSource string    `json:"mediaSource"`
	AssignedAt  time.Time `json:"assignedAt"`
}

type GroupDetail struct {
	Group   LearningGroup         `json:"group"`
	MyRole  string                `json:"myRole"`
	Members []GroupMemberProgress `json:"members"`
	Lessons []GroupLessonItem     `json:"lessons"`
}

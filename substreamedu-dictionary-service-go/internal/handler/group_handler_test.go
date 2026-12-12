package handler

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/model"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/repository"
)

type fakeGroupRepo struct {
	createFn     func(ctx context.Context, ownerID uuid.UUID, ownerEmail, name, description, targetLevel string) (*model.LearningGroup, error)
	listFn       func(ctx context.Context, userID uuid.UUID) ([]model.LearningGroup, error)
	detailFn     func(ctx context.Context, groupID, requesterID uuid.UUID) (*model.GroupDetail, error)
	joinFn       func(ctx context.Context, userID uuid.UUID, userEmail, inviteCode string) (*model.LearningGroup, bool, error)
	deleteFn     func(ctx context.Context, groupID, ownerID uuid.UUID) error
	updateSetFn  func(ctx context.Context, groupID, ownerID uuid.UUID, meetingURL, scheduleNote string) error
	regenFn      func(ctx context.Context, groupID, ownerID uuid.UUID) (string, error)
	removeMemFn  func(ctx context.Context, groupID, ownerID, memberID uuid.UUID) error
	leaveFn      func(ctx context.Context, groupID, userID uuid.UUID) error
	assignFn     func(ctx context.Context, groupID, ownerID, lessonID uuid.UUID) error
	unassignFn   func(ctx context.Context, groupID, ownerID, lessonID uuid.UUID) error
}

func (f *fakeGroupRepo) CreateGroup(ctx context.Context, ownerID uuid.UUID, ownerEmail, name, description, targetLevel string) (*model.LearningGroup, error) {
	return f.createFn(ctx, ownerID, ownerEmail, name, description, targetLevel)
}
func (f *fakeGroupRepo) ListGroupsForUser(ctx context.Context, userID uuid.UUID) ([]model.LearningGroup, error) {
	return f.listFn(ctx, userID)
}
func (f *fakeGroupRepo) GetGroupDetail(ctx context.Context, groupID, requesterID uuid.UUID) (*model.GroupDetail, error) {
	return f.detailFn(ctx, groupID, requesterID)
}
func (f *fakeGroupRepo) JoinByInviteCode(ctx context.Context, userID uuid.UUID, userEmail, inviteCode string) (*model.LearningGroup, bool, error) {
	return f.joinFn(ctx, userID, userEmail, inviteCode)
}
func (f *fakeGroupRepo) DeleteGroup(ctx context.Context, groupID, ownerID uuid.UUID) error {
	return f.deleteFn(ctx, groupID, ownerID)
}
func (f *fakeGroupRepo) UpdateGroupSettings(ctx context.Context, groupID, ownerID uuid.UUID, meetingURL, scheduleNote string) error {
	if f.updateSetFn != nil {
		return f.updateSetFn(ctx, groupID, ownerID, meetingURL, scheduleNote)
	}
	return nil
}
func (f *fakeGroupRepo) RegenerateInviteCode(ctx context.Context, groupID, ownerID uuid.UUID) (string, error) {
	return f.regenFn(ctx, groupID, ownerID)
}
func (f *fakeGroupRepo) RemoveMember(ctx context.Context, groupID, ownerID, memberID uuid.UUID) error {
	return f.removeMemFn(ctx, groupID, ownerID, memberID)
}
func (f *fakeGroupRepo) LeaveGroup(ctx context.Context, groupID, userID uuid.UUID) error {
	return f.leaveFn(ctx, groupID, userID)
}
func (f *fakeGroupRepo) AssignLesson(ctx context.Context, groupID, ownerID, lessonID uuid.UUID) error {
	return f.assignFn(ctx, groupID, ownerID, lessonID)
}
func (f *fakeGroupRepo) UnassignLesson(ctx context.Context, groupID, ownerID, lessonID uuid.UUID) error {
	return f.unassignFn(ctx, groupID, ownerID, lessonID)
}

func setupGroupTestRouter(h *GroupHandler, userID, email string) *gin.Engine {
	gin.SetMode(gin.TestMode)
	r := gin.New()
	r.Use(func(c *gin.Context) {
		if userID != "" {
			c.Set("userID", userID)
			c.Set("userEmail", email)
		}
		c.Next()
	})
	g := r.Group("/groups")
	g.GET("", h.ListGroups)
	g.POST("", h.CreateGroup)
	g.POST("/join", h.JoinGroup)
	g.GET("/:groupId", h.GetGroupDetail)
	g.DELETE("/:groupId", h.DeleteGroup)
	g.POST("/:groupId/regenerate-code", h.RegenerateInviteCode)
	g.DELETE("/:groupId/members/:memberId", h.RemoveMember)
	g.POST("/:groupId/leave", h.LeaveGroup)
	g.POST("/:groupId/lessons", h.AssignLesson)
	g.DELETE("/:groupId/lessons/:lessonId", h.UnassignLesson)
	return r
}

func TestNormalizeAndGenerateInviteCode(t *testing.T) {
	code, err := repository.GenerateInviteCode()
	if err != nil {
		t.Fatalf("GenerateInviteCode failed: %v", err)
	}
	if len(code) != 9 || code[4] != '-' {
		t.Fatalf("expected XXXX-XXXX format, got %q", code)
	}
	if got := repository.NormalizeInviteCode(" ab23 cd45 "); got != "AB23-CD45" {
		t.Fatalf("expected AB23-CD45, got %q", got)
	}
}

func TestCreateGroup_SuccessAndValidation(t *testing.T) {
	uid := uuid.New()
	repo := &fakeGroupRepo{
		createFn: func(_ context.Context, ownerID uuid.UUID, ownerEmail, name, description, targetLevel string) (*model.LearningGroup, error) {
			if ownerID != uid || ownerEmail != "teacher@example.com" || targetLevel != "B2" {
				t.Fatalf("unexpected args: %v %s %s", ownerID, ownerEmail, targetLevel)
			}
			return &model.LearningGroup{
				ID:          uuid.New(),
				OwnerID:     ownerID,
				OwnerEmail:  ownerEmail,
				Name:        name,
				Description: description,
				TargetLevel: targetLevel,
				InviteCode:  "AB23-CD45",
				MyRole:      model.GroupRoleTeacher,
				MemberCount: 1,
			}, nil
		},
	}

	r := setupGroupTestRouter(NewGroupHandler(repo), uid.String(), "teacher@example.com")

	// Empty name rejected
	w := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodPost, "/groups", bytes.NewBufferString(`{"name":"   "}`))
	req.Header.Set("Content-Type", "application/json")
	r.ServeHTTP(w, req)
	if w.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 for blank name, got %d", w.Code)
	}

	// Valid creation
	w = httptest.NewRecorder()
	req = httptest.NewRequest(http.MethodPost, "/groups", bytes.NewBufferString(`{"name":"English B2","targetLevel":"b2"}`))
	req.Header.Set("Content-Type", "application/json")
	r.ServeHTTP(w, req)
	if w.Code != http.StatusCreated {
		t.Fatalf("expected 201, got %d: %s", w.Code, w.Body.String())
	}
}

func TestJoinGroup_NotFoundAndSuccess(t *testing.T) {
	uid := uuid.New()
	groupID := uuid.New()
	repo := &fakeGroupRepo{
		joinFn: func(_ context.Context, _ uuid.UUID, _ string, inviteCode string) (*model.LearningGroup, bool, error) {
			if repository.NormalizeInviteCode(inviteCode) != "AB23-CD45" {
				return nil, false, repository.ErrGroupNotFound
			}
			return &model.LearningGroup{ID: groupID, Name: "Class A", MyRole: model.GroupRoleStudent}, false, nil
		},
	}
	r := setupGroupTestRouter(NewGroupHandler(repo), uid.String(), "student@example.com")

	// Invalid code -> 404
	w := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodPost, "/groups/join", bytes.NewBufferString(`{"inviteCode":"XXXX-YYYY"}`))
	req.Header.Set("Content-Type", "application/json")
	r.ServeHTTP(w, req)
	if w.Code != http.StatusNotFound {
		t.Fatalf("expected 404, got %d", w.Code)
	}

	// Valid code -> 200
	w = httptest.NewRecorder()
	req = httptest.NewRequest(http.MethodPost, "/groups/join", bytes.NewBufferString(`{"inviteCode":"ab23cd45"}`))
	req.Header.Set("Content-Type", "application/json")
	r.ServeHTTP(w, req)
	if w.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d: %s", w.Code, w.Body.String())
	}

	var resp map[string]any
	if err := json.Unmarshal(w.Body.Bytes(), &resp); err != nil {
		t.Fatalf("invalid json: %v", err)
	}
	if resp["status"] != "success" {
		t.Fatalf("expected success status, got %v", resp)
	}
}

func TestGetGroupDetail_Forbidden(t *testing.T) {
	uid := uuid.New()
	repo := &fakeGroupRepo{
		detailFn: func(_ context.Context, _, _ uuid.UUID) (*model.GroupDetail, error) {
			return nil, repository.ErrGroupForbidden
		},
	}
	r := setupGroupTestRouter(NewGroupHandler(repo), uid.String(), "outsider@example.com")

	w := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodGet, "/groups/"+uuid.New().String(), nil)
	r.ServeHTTP(w, req)
	if w.Code != http.StatusForbidden {
		t.Fatalf("expected 403, got %d", w.Code)
	}
}

func TestGroupLimits_ReturnBadRequest(t *testing.T) {
	uid := uuid.New()
	repo := &fakeGroupRepo{
		createFn: func(_ context.Context, _ uuid.UUID, _, _, _, _ string) (*model.LearningGroup, error) {
			return nil, repository.ErrGroupLimitReached
		},
		joinFn: func(_ context.Context, _ uuid.UUID, _, _ string) (*model.LearningGroup, bool, error) {
			return nil, false, repository.ErrGroupFull
		},
	}
	r := setupGroupTestRouter(NewGroupHandler(repo), uid.String(), "user@example.com")

	w := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodPost, "/groups", bytes.NewBufferString(`{"name":"Overflow"}`))
	req.Header.Set("Content-Type", "application/json")
	r.ServeHTTP(w, req)
	if w.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 for group limit reached, got %d", w.Code)
	}

	w = httptest.NewRecorder()
	req = httptest.NewRequest(http.MethodPost, "/groups/join", bytes.NewBufferString(`{"inviteCode":"AB23-CD45"}`))
	req.Header.Set("Content-Type", "application/json")
	r.ServeHTTP(w, req)
	if w.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 for group full, got %d", w.Code)
	}
}

func TestIsValidMeetingURL(t *testing.T) {
	if !isValidMeetingURL("") || !isValidMeetingURL("https://meet.google.com/abc-defg-hij") || !isValidMeetingURL("https://zoom.us/j/123456") {
		t.Fatal("expected empty and https URLs to be valid")
	}
	if isValidMeetingURL("javascript:alert(1)") || isValidMeetingURL("ftp://example.com") || isValidMeetingURL("not-a-url") {
		t.Fatal("expected non-http(s) URLs to be rejected")
	}
}

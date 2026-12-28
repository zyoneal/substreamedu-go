package handler

import (
	"context"
	"errors"
	"net/http"
	"strings"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/client"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/dto"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/repository"
)

type GroupHandler struct {
	repo           repository.GroupRepository
	assignmentRepo repository.AssignmentRepository
	wordSetRepo    repository.WordSetRepository
	boardRepo      repository.GroupBoardRepository
	iamClient      *client.IAMClient
}

func NewGroupHandler(repo repository.GroupRepository, assignmentRepo ...repository.AssignmentRepository) *GroupHandler {
	var ar repository.AssignmentRepository
	if len(assignmentRepo) > 0 {
		ar = assignmentRepo[0]
	}
	return &GroupHandler{repo: repo, assignmentRepo: ar}
}

func (h *GroupHandler) WithWordSetRepository(wsRepo repository.WordSetRepository) *GroupHandler {
	h.wordSetRepo = wsRepo
	return h
}

func (h *GroupHandler) WithBoardRepository(boardRepo repository.GroupBoardRepository) *GroupHandler {
	h.boardRepo = boardRepo
	return h
}

// WithIAMClient configures profile lookups for group members.
func (h *GroupHandler) WithIAMClient(iamClient *client.IAMClient) *GroupHandler {
	h.iamClient = iamClient
	return h
}

// profilesOf returns the names and photos IAM knows. They only decorate a response, so it goes out without them when IAM fails.
func (h *GroupHandler) profilesOf(ctx context.Context, ids []uuid.UUID) map[uuid.UUID]client.UserProfileInfo {
	if h.iamClient == nil || len(ids) == 0 {
		return nil
	}
	profiles, err := h.iamClient.GetUserProfiles(ctx, ids)
	if err != nil {
		return nil
	}
	return profiles
}

func (h *GroupHandler) getAuthUser(c *gin.Context) (uuid.UUID, string, bool) {
	val, exists := c.Get("userID")
	if !exists {
		c.JSON(http.StatusUnauthorized, dto.ApiResponse{Status: "error", Message: "Unauthorized"})
		return uuid.Nil, "", false
	}
	userIDStr, ok := val.(string)
	if !ok || userIDStr == "" {
		c.JSON(http.StatusUnauthorized, dto.ApiResponse{Status: "error", Message: "Unauthorized"})
		return uuid.Nil, "", false
	}
	uid, err := uuid.Parse(userIDStr)
	if err != nil {
		c.JSON(http.StatusUnauthorized, dto.ApiResponse{Status: "error", Message: "Invalid user ID"})
		return uuid.Nil, "", false
	}
	email := ""
	if ev, ok := c.Get("userEmail"); ok {
		if es, ok := ev.(string); ok {
			email = strings.TrimSpace(es)
		}
	}
	return uid, email, true
}

func mapGroupError(c *gin.Context, err error) {
	switch {
	case errors.Is(err, repository.ErrAttemptsExist):
		c.JSON(http.StatusConflict, dto.ApiResponse{Status: "error", Message: "Cannot delete started or submitted assignments"})
	case errors.Is(err, repository.ErrGroupNotFound):
		c.JSON(http.StatusNotFound, dto.ApiResponse{Status: "error", Message: "Group not found"})
	case errors.Is(err, repository.ErrGroupForbidden):
		c.JSON(http.StatusForbidden, dto.ApiResponse{Status: "error", Message: "Forbidden"})
	case errors.Is(err, repository.ErrLessonNotFound):
		c.JSON(http.StatusNotFound, dto.ApiResponse{Status: "error", Message: "Lesson not found"})
	case errors.Is(err, repository.ErrCannotRemoveOwner):
		c.JSON(http.StatusBadRequest, dto.ApiResponse{Status: "error", Message: "Cannot remove the group teacher"})
	case errors.Is(err, repository.ErrOwnerCannotLeave):
		c.JSON(http.StatusBadRequest, dto.ApiResponse{Status: "error", Message: "Group teacher cannot leave; delete the group instead"})
	case errors.Is(err, repository.ErrGroupLimitReached):
		c.JSON(http.StatusBadRequest, dto.ApiResponse{Status: "error", Message: "Maximum number of groups reached"})
	case errors.Is(err, repository.ErrGroupFull):
		c.JSON(http.StatusBadRequest, dto.ApiResponse{Status: "error", Message: "This group has reached the maximum number of members"})
	case invalidText(err):
		c.JSON(http.StatusBadRequest, dto.ApiResponse{Status: "error", Message: "Invalid characters in request"})
	default:
		c.JSON(http.StatusInternalServerError, dto.ApiResponse{Status: "error", Message: "Internal server error"})
	}
}

func (h *GroupHandler) ListGroups(c *gin.Context) {
	userID, _, ok := h.getAuthUser(c)
	if !ok {
		return
	}

	groups, err := h.repo.ListGroupsForUser(c.Request.Context(), userID)
	if err != nil {
		mapGroupError(c, err)
		return
	}

	c.JSON(http.StatusOK, dto.ApiResponse{Status: "success", Data: groups})
}

type createGroupRequest struct {
	Name        string `json:"name" binding:"required"`
	Description string `json:"description"`
	TargetLevel string `json:"targetLevel"`
}

func (h *GroupHandler) CreateGroup(c *gin.Context) {
	userID, email, ok := h.getAuthUser(c)
	if !ok {
		return
	}

	var req createGroupRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, dto.ApiResponse{Status: "error", Message: "Group name is required"})
		return
	}

	name := strings.TrimSpace(req.Name)
	if name == "" || len([]rune(name)) > 120 {
		c.JSON(http.StatusBadRequest, dto.ApiResponse{Status: "error", Message: "Group name must be between 1 and 120 characters"})
		return
	}

	description := strings.TrimSpace(req.Description)
	if len([]rune(description)) > 500 {
		c.JSON(http.StatusBadRequest, dto.ApiResponse{Status: "error", Message: "Description is too long (max 500 characters)"})
		return
	}

	targetLevel := strings.TrimSpace(strings.ToUpper(req.TargetLevel))
	if targetLevel == "" {
		targetLevel = "B1"
	}

	grp, err := h.repo.CreateGroup(c.Request.Context(), userID, email, name, description, targetLevel)
	if err != nil {
		mapGroupError(c, err)
		return
	}

	c.JSON(http.StatusCreated, dto.ApiResponse{Status: "success", Data: grp})
}

type joinGroupRequest struct {
	InviteCode string `json:"inviteCode" binding:"required"`
}

func (h *GroupHandler) JoinGroup(c *gin.Context) {
	userID, email, ok := h.getAuthUser(c)
	if !ok {
		return
	}

	var req joinGroupRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, dto.ApiResponse{Status: "error", Message: "Invite code is required"})
		return
	}

	grp, alreadyMember, err := h.repo.JoinByInviteCode(c.Request.Context(), userID, email, req.InviteCode)
	if err != nil {
		if errors.Is(err, repository.ErrGroupNotFound) {
			c.JSON(http.StatusNotFound, dto.ApiResponse{Status: "error", Message: "Invalid invite code. Please check with your teacher."})
			return
		}
		mapGroupError(c, err)
		return
	}

	c.JSON(http.StatusOK, dto.ApiResponse{
		Status: "success",
		Data: gin.H{
			"group":         grp,
			"alreadyMember": alreadyMember,
		},
	})
}

func (h *GroupHandler) GetGroupDetail(c *gin.Context) {
	userID, _, ok := h.getAuthUser(c)
	if !ok {
		return
	}

	groupID, err := uuid.Parse(c.Param("groupId"))
	if err != nil {
		c.JSON(http.StatusBadRequest, dto.ApiResponse{Status: "error", Message: "Invalid group ID"})
		return
	}

	detail, err := h.repo.GetGroupDetail(c.Request.Context(), groupID, userID)
	if err != nil {
		mapGroupError(c, err)
		return
	}

	ids := make([]uuid.UUID, 0, len(detail.Members))
	for _, m := range detail.Members {
		ids = append(ids, m.UserID)
	}
	profiles := h.profilesOf(c.Request.Context(), ids)
	for i := range detail.Members {
		if p, ok := profiles[detail.Members[i].UserID]; ok {
			detail.Members[i].DisplayName = p.DisplayName
			detail.Members[i].AvatarURL = p.AvatarURL
		}
	}

	c.JSON(http.StatusOK, dto.ApiResponse{Status: "success", Data: detail})
}

func (h *GroupHandler) DeleteGroup(c *gin.Context) {
	userID, _, ok := h.getAuthUser(c)
	if !ok {
		return
	}

	groupID, err := uuid.Parse(c.Param("groupId"))
	if err != nil {
		c.JSON(http.StatusBadRequest, dto.ApiResponse{Status: "error", Message: "Invalid group ID"})
		return
	}

	if err := h.repo.DeleteGroup(c.Request.Context(), groupID, userID); err != nil {
		mapGroupError(c, err)
		return
	}

	c.JSON(http.StatusOK, dto.ApiResponse{Status: "success", Message: "Group deleted"})
}

func (h *GroupHandler) RegenerateInviteCode(c *gin.Context) {
	userID, _, ok := h.getAuthUser(c)
	if !ok {
		return
	}

	groupID, err := uuid.Parse(c.Param("groupId"))
	if err != nil {
		c.JSON(http.StatusBadRequest, dto.ApiResponse{Status: "error", Message: "Invalid group ID"})
		return
	}

	code, err := h.repo.RegenerateInviteCode(c.Request.Context(), groupID, userID)
	if err != nil {
		mapGroupError(c, err)
		return
	}

	c.JSON(http.StatusOK, dto.ApiResponse{
		Status: "success",
		Data:   gin.H{"inviteCode": code},
	})
}

func (h *GroupHandler) RemoveMember(c *gin.Context) {
	userID, _, ok := h.getAuthUser(c)
	if !ok {
		return
	}

	groupID, err := uuid.Parse(c.Param("groupId"))
	if err != nil {
		c.JSON(http.StatusBadRequest, dto.ApiResponse{Status: "error", Message: "Invalid group ID"})
		return
	}
	memberID, err := uuid.Parse(c.Param("memberId"))
	if err != nil {
		c.JSON(http.StatusBadRequest, dto.ApiResponse{Status: "error", Message: "Invalid member ID"})
		return
	}

	if err := h.repo.RemoveMember(c.Request.Context(), groupID, userID, memberID); err != nil {
		mapGroupError(c, err)
		return
	}

	c.JSON(http.StatusOK, dto.ApiResponse{Status: "success", Message: "Member removed"})
}

func (h *GroupHandler) LeaveGroup(c *gin.Context) {
	userID, _, ok := h.getAuthUser(c)
	if !ok {
		return
	}

	groupID, err := uuid.Parse(c.Param("groupId"))
	if err != nil {
		c.JSON(http.StatusBadRequest, dto.ApiResponse{Status: "error", Message: "Invalid group ID"})
		return
	}

	if err := h.repo.LeaveGroup(c.Request.Context(), groupID, userID); err != nil {
		mapGroupError(c, err)
		return
	}

	c.JSON(http.StatusOK, dto.ApiResponse{Status: "success", Message: "Left group"})
}

type assignLessonRequest struct {
	LessonID string `json:"lessonId" binding:"required"`
}

func (h *GroupHandler) AssignLesson(c *gin.Context) {
	userID, _, ok := h.getAuthUser(c)
	if !ok {
		return
	}

	groupID, err := uuid.Parse(c.Param("groupId"))
	if err != nil {
		c.JSON(http.StatusBadRequest, dto.ApiResponse{Status: "error", Message: "Invalid group ID"})
		return
	}

	var req assignLessonRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, dto.ApiResponse{Status: "error", Message: "Lesson ID is required"})
		return
	}

	lessonID, err := uuid.Parse(req.LessonID)
	if err != nil {
		c.JSON(http.StatusBadRequest, dto.ApiResponse{Status: "error", Message: "Invalid lesson ID"})
		return
	}

	if err := h.repo.AssignLesson(c.Request.Context(), groupID, userID, lessonID); err != nil {
		mapGroupError(c, err)
		return
	}

	c.JSON(http.StatusOK, dto.ApiResponse{Status: "success", Message: "Lesson assigned"})
}

func (h *GroupHandler) UnassignLesson(c *gin.Context) {
	userID, _, ok := h.getAuthUser(c)
	if !ok {
		return
	}

	groupID, err := uuid.Parse(c.Param("groupId"))
	if err != nil {
		c.JSON(http.StatusBadRequest, dto.ApiResponse{Status: "error", Message: "Invalid group ID"})
		return
	}

	lessonID, err := uuid.Parse(c.Param("lessonId"))
	if err != nil {
		c.JSON(http.StatusBadRequest, dto.ApiResponse{Status: "error", Message: "Invalid lesson ID"})
		return
	}

	if err := h.repo.UnassignLesson(c.Request.Context(), groupID, userID, lessonID); err != nil {
		mapGroupError(c, err)
		return
	}

	c.JSON(http.StatusOK, dto.ApiResponse{Status: "success", Message: "Lesson removed from group"})
}

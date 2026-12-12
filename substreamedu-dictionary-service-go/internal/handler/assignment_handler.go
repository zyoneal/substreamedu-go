package handler

import (
	"errors"
	"net/http"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/dto"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/repository"
)

func mapAssignmentError(c *gin.Context, err error) {
	switch {
	case errors.Is(err, repository.ErrAssignmentNotFound):
		c.JSON(http.StatusNotFound, dto.ApiResponse{Status: "error", Message: "Assignment not found"})
	case errors.Is(err, repository.ErrAssignmentForbidden):
		c.JSON(http.StatusForbidden, dto.ApiResponse{Status: "error", Message: "Forbidden"})
	default:
		mapGroupError(c, err)
	}
}

type createAssignmentRequest struct {
	LessonID     string  `json:"lessonId" binding:"required"`
	Title        string  `json:"title"`
	Instructions string  `json:"instructions"`
	DueAt        *string `json:"dueAt"`
}

func (h *GroupHandler) CreateAssignment(c *gin.Context) {
	if h.assignmentRepo == nil {
		c.JSON(http.StatusServiceUnavailable, dto.ApiResponse{Status: "error", Message: "Assignments unavailable"})
		return
	}
	userID, _, ok := h.getAuthUser(c)
	if !ok {
		return
	}

	groupID, err := uuid.Parse(c.Param("groupId"))
	if err != nil {
		c.JSON(http.StatusBadRequest, dto.ApiResponse{Status: "error", Message: "Invalid group ID"})
		return
	}

	var req createAssignmentRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, dto.ApiResponse{Status: "error", Message: "Lesson ID is required"})
		return
	}

	lessonID, err := uuid.Parse(req.LessonID)
	if err != nil {
		c.JSON(http.StatusBadRequest, dto.ApiResponse{Status: "error", Message: "Invalid lesson ID"})
		return
	}

	var dueAt *time.Time
	if req.DueAt != nil && strings.TrimSpace(*req.DueAt) != "" {
		parsed, err := time.Parse(time.RFC3339, strings.TrimSpace(*req.DueAt))
		if err != nil {
			c.JSON(http.StatusBadRequest, dto.ApiResponse{Status: "error", Message: "Invalid dueAt format (expected RFC3339)"})
			return
		}
		dueAt = &parsed
	}

	item, err := h.assignmentRepo.CreateAssignment(c.Request.Context(), groupID, userID, lessonID, req.Title, req.Instructions, dueAt)
	if err != nil {
		mapAssignmentError(c, err)
		return
	}

	c.JSON(http.StatusCreated, dto.ApiResponse{Status: "success", Data: item})
}

func (h *GroupHandler) ListGroupAssignments(c *gin.Context) {
	if h.assignmentRepo == nil {
		c.JSON(http.StatusServiceUnavailable, dto.ApiResponse{Status: "error", Message: "Assignments unavailable"})
		return
	}
	userID, _, ok := h.getAuthUser(c)
	if !ok {
		return
	}

	groupID, err := uuid.Parse(c.Param("groupId"))
	if err != nil {
		c.JSON(http.StatusBadRequest, dto.ApiResponse{Status: "error", Message: "Invalid group ID"})
		return
	}

	items, err := h.assignmentRepo.ListGroupAssignments(c.Request.Context(), groupID, userID)
	if err != nil {
		mapAssignmentError(c, err)
		return
	}

	c.JSON(http.StatusOK, dto.ApiResponse{Status: "success", Data: items})
}

func (h *GroupHandler) DeleteAssignment(c *gin.Context) {
	if h.assignmentRepo == nil {
		c.JSON(http.StatusServiceUnavailable, dto.ApiResponse{Status: "error", Message: "Assignments unavailable"})
		return
	}
	userID, _, ok := h.getAuthUser(c)
	if !ok {
		return
	}

	groupID, err := uuid.Parse(c.Param("groupId"))
	if err != nil {
		c.JSON(http.StatusBadRequest, dto.ApiResponse{Status: "error", Message: "Invalid group ID"})
		return
	}

	assignmentID, err := uuid.Parse(c.Param("assignmentId"))
	if err != nil {
		c.JSON(http.StatusBadRequest, dto.ApiResponse{Status: "error", Message: "Invalid assignment ID"})
		return
	}

	if err := h.assignmentRepo.DeleteAssignment(c.Request.Context(), groupID, assignmentID, userID); err != nil {
		mapAssignmentError(c, err)
		return
	}

	c.JSON(http.StatusOK, dto.ApiResponse{Status: "success", Message: "Assignment deleted"})
}

func (h *GroupHandler) ListMyAssignments(c *gin.Context) {
	if h.assignmentRepo == nil {
		c.JSON(http.StatusServiceUnavailable, dto.ApiResponse{Status: "error", Message: "Assignments unavailable"})
		return
	}
	userID, _, ok := h.getAuthUser(c)
	if !ok {
		return
	}

	items, err := h.assignmentRepo.ListMyPendingAssignments(c.Request.Context(), userID)
	if err != nil {
		mapAssignmentError(c, err)
		return
	}

	c.JSON(http.StatusOK, dto.ApiResponse{Status: "success", Data: items})
}

func (h *GroupHandler) OpenAssignment(c *gin.Context) {
	if h.assignmentRepo == nil {
		c.JSON(http.StatusServiceUnavailable, dto.ApiResponse{Status: "error", Message: "Assignments unavailable"})
		return
	}
	userID, _, ok := h.getAuthUser(c)
	if !ok {
		return
	}

	assignmentID, err := uuid.Parse(c.Param("assignmentId"))
	if err != nil {
		c.JSON(http.StatusBadRequest, dto.ApiResponse{Status: "error", Message: "Invalid assignment ID"})
		return
	}

	if err := h.assignmentRepo.MarkAssignmentOpened(c.Request.Context(), assignmentID, userID); err != nil {
		mapAssignmentError(c, err)
		return
	}

	c.JSON(http.StatusOK, dto.ApiResponse{Status: "success", Message: "Assignment opened"})
}

type submitAssignmentRequest struct {
	ComprehensionAnswers map[string]int    `json:"comprehensionAnswers"`
	GrammarAnswers       map[string]string `json:"grammarAnswers"`
}

func (h *GroupHandler) SubmitAssignment(c *gin.Context) {
	if h.assignmentRepo == nil {
		c.JSON(http.StatusServiceUnavailable, dto.ApiResponse{Status: "error", Message: "Assignments unavailable"})
		return
	}
	userID, _, ok := h.getAuthUser(c)
	if !ok {
		return
	}

	assignmentID, err := uuid.Parse(c.Param("assignmentId"))
	if err != nil {
		c.JSON(http.StatusBadRequest, dto.ApiResponse{Status: "error", Message: "Invalid assignment ID"})
		return
	}

	var req submitAssignmentRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, dto.ApiResponse{Status: "error", Message: "Invalid submission body"})
		return
	}

	result, err := h.assignmentRepo.SubmitAssignment(c.Request.Context(), assignmentID, userID, req.ComprehensionAnswers, req.GrammarAnswers)
	if err != nil {
		mapAssignmentError(c, err)
		return
	}

	c.JSON(http.StatusOK, dto.ApiResponse{Status: "success", Data: result})
}

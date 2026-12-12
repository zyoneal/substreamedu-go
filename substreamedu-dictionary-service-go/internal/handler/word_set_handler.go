package handler

import (
	"errors"
	"net/http"
	"net/url"
	"strings"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/dto"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/repository"
)

func isValidMeetingURL(raw string) bool {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" {
		return true
	}
	u, err := url.Parse(trimmed)
	if err != nil || u.Host == "" {
		return false
	}
	scheme := strings.ToLower(u.Scheme)
	return scheme == "https" || scheme == "http"
}

type updateGroupSettingsRequest struct {
	MeetingURL   string `json:"meetingUrl"`
	ScheduleNote string `json:"scheduleNote"`
}

func (h *GroupHandler) UpdateGroupSettings(c *gin.Context) {
	userID, _, ok := h.getAuthUser(c)
	if !ok {
		return
	}

	groupID, err := uuid.Parse(c.Param("groupId"))
	if err != nil {
		c.JSON(http.StatusBadRequest, dto.ApiResponse{Status: "error", Message: "Invalid group ID"})
		return
	}

	var req updateGroupSettingsRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, dto.ApiResponse{Status: "error", Message: "Invalid request body"})
		return
	}

	if !isValidMeetingURL(req.MeetingURL) {
		c.JSON(http.StatusBadRequest, dto.ApiResponse{Status: "error", Message: "Meeting link must start with https:// or http://"})
		return
	}
	if len([]rune(strings.TrimSpace(req.ScheduleNote))) > 200 {
		c.JSON(http.StatusBadRequest, dto.ApiResponse{Status: "error", Message: "Schedule note is too long (max 200 characters)"})
		return
	}

	if err := h.repo.UpdateGroupSettings(c.Request.Context(), groupID, userID, req.MeetingURL, req.ScheduleNote); err != nil {
		mapGroupError(c, err)
		return
	}

	c.JSON(http.StatusOK, dto.ApiResponse{Status: "success", Message: "Group settings updated"})
}

func mapWordSetError(c *gin.Context, err error) {
	switch {
	case errors.Is(err, repository.ErrWordSetNotFound):
		c.JSON(http.StatusNotFound, dto.ApiResponse{Status: "error", Message: "Word set not found"})
	case errors.Is(err, repository.ErrWordSetForbidden):
		c.JSON(http.StatusForbidden, dto.ApiResponse{Status: "error", Message: "Forbidden"})
	case errors.Is(err, repository.ErrWordSetEmpty):
		c.JSON(http.StatusBadRequest, dto.ApiResponse{Status: "error", Message: "Word set must contain at least one word"})
	default:
		mapGroupError(c, err)
	}
}

func (h *GroupHandler) ListGroupWordSets(c *gin.Context) {
	if h.wordSetRepo == nil {
		c.JSON(http.StatusServiceUnavailable, dto.ApiResponse{Status: "error", Message: "Word sets unavailable"})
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

	sets, err := h.wordSetRepo.ListGroupWordSets(c.Request.Context(), groupID, userID)
	if err != nil {
		mapWordSetError(c, err)
		return
	}

	c.JSON(http.StatusOK, dto.ApiResponse{Status: "success", Data: sets})
}

type createWordSetRequest struct {
	Title          string                        `json:"title"`
	SourceLessonID *string                       `json:"sourceLessonId"`
	Items          []repository.WordSetItemInput `json:"items"`
}

func (h *GroupHandler) CreateWordSet(c *gin.Context) {
	if h.wordSetRepo == nil {
		c.JSON(http.StatusServiceUnavailable, dto.ApiResponse{Status: "error", Message: "Word sets unavailable"})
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

	var req createWordSetRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, dto.ApiResponse{Status: "error", Message: "Invalid request body"})
		return
	}

	var sourceLessonUUID *uuid.UUID
	if req.SourceLessonID != nil && strings.TrimSpace(*req.SourceLessonID) != "" {
		parsed, err := uuid.Parse(strings.TrimSpace(*req.SourceLessonID))
		if err != nil {
			c.JSON(http.StatusBadRequest, dto.ApiResponse{Status: "error", Message: "Invalid sourceLessonId"})
			return
		}
		sourceLessonUUID = &parsed
	}

	ws, err := h.wordSetRepo.CreateWordSet(c.Request.Context(), groupID, userID, req.Title, sourceLessonUUID, req.Items)
	if err != nil {
		mapWordSetError(c, err)
		return
	}

	c.JSON(http.StatusCreated, dto.ApiResponse{Status: "success", Data: ws})
}

func (h *GroupHandler) DeleteWordSet(c *gin.Context) {
	if h.wordSetRepo == nil {
		c.JSON(http.StatusServiceUnavailable, dto.ApiResponse{Status: "error", Message: "Word sets unavailable"})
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
	wordSetID, err := uuid.Parse(c.Param("wordSetId"))
	if err != nil {
		c.JSON(http.StatusBadRequest, dto.ApiResponse{Status: "error", Message: "Invalid word set ID"})
		return
	}

	if err := h.wordSetRepo.DeleteWordSet(c.Request.Context(), groupID, wordSetID, userID); err != nil {
		mapWordSetError(c, err)
		return
	}

	c.JSON(http.StatusOK, dto.ApiResponse{Status: "success", Message: "Word set deleted"})
}

func (h *GroupHandler) AdoptWordSet(c *gin.Context) {
	if h.wordSetRepo == nil {
		c.JSON(http.StatusServiceUnavailable, dto.ApiResponse{Status: "error", Message: "Word sets unavailable"})
		return
	}
	userID, _, ok := h.getAuthUser(c)
	if !ok {
		return
	}

	wordSetID, err := uuid.Parse(c.Param("wordSetId"))
	if err != nil {
		c.JSON(http.StatusBadRequest, dto.ApiResponse{Status: "error", Message: "Invalid word set ID"})
		return
	}

	result, err := h.wordSetRepo.AdoptWordSet(c.Request.Context(), wordSetID, userID)
	if err != nil {
		mapWordSetError(c, err)
		return
	}

	c.JSON(http.StatusOK, dto.ApiResponse{Status: "success", Data: result})
}

type addWordToGroupRequest struct {
	WordSetTitle string `json:"wordSetTitle"`
	Text         string `json:"text" binding:"required"`
	Translation  string `json:"translation"`
	Context      string `json:"context"`
	Definition   string `json:"definition"`
	CEFR         string `json:"cefr"`
}

func (h *GroupHandler) AddWordToGroup(c *gin.Context) {
	if h.wordSetRepo == nil {
		c.JSON(http.StatusServiceUnavailable, dto.ApiResponse{Status: "error", Message: "Word sets unavailable"})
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

	var req addWordToGroupRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, dto.ApiResponse{Status: "error", Message: "Word text is required"})
		return
	}

	result, err := h.wordSetRepo.AddWordToGroupWordSet(
		c.Request.Context(),
		groupID,
		userID,
		req.WordSetTitle,
		repository.WordSetItemInput{
			Text:        req.Text,
			Translation: req.Translation,
			Context:     req.Context,
			Definition:  req.Definition,
			CEFR:        req.CEFR,
		},
	)
	if err != nil {
		mapWordSetError(c, err)
		return
	}

	statusCode := http.StatusCreated
	if result.AlreadyExists {
		statusCode = http.StatusOK
	}
	c.JSON(statusCode, dto.ApiResponse{Status: "success", Data: result})
}

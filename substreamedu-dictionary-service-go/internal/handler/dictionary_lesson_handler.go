package handler

import (
	"context"
	"errors"
	"net/http"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/dto"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/service"
)

// GenerateLessonPlan creates a comprehensive lesson plan using AI from video subtitles
func (h *DictionaryHandler) GenerateLessonPlan(c *gin.Context) {
	var req dto.GenerateLessonRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, dto.ApiResponse{Status: "error", Message: "Invalid request payload: " + err.Error()})
		return
	}

	plan, err := h.aiService.GenerateLessonPlan(c.Request.Context(), req)
	if errors.Is(err, service.ErrLessonUnavailable) {
		// Not a 5xx: five of them in a row make the gateway close the whole service.
		c.JSON(http.StatusFailedDependency, dto.ApiResponse{Status: "error", Message: "The lesson could not be generated, try again"})
		return
	}
	if err != nil {
		c.JSON(http.StatusInternalServerError, dto.ApiResponse{Status: "error", Message: "Failed to generate lesson plan: " + err.Error()})
		return
	}

	c.JSON(http.StatusOK, dto.ApiResponse{
		Status: "success",
		Data:   plan,
	})
}

// SaveLessonPlan saves a new or customized lesson plan to the database
func (h *DictionaryHandler) SaveLessonPlan(c *gin.Context) {
	if h.lessonRepo == nil {
		c.JSON(http.StatusInternalServerError, dto.ApiResponse{Status: "error", Message: "Lesson repository not initialized"})
		return
	}

	ctx, cancel := context.WithTimeout(c.Request.Context(), 9500*time.Millisecond)
	defer cancel()
	req, valid := h.publication(ctx, c)
	if !valid {
		return
	}

	var userStr *string
	if uid := h.getOptionalUserId(c); uid != nil {
		str := uid.String()
		userStr = &str
	}

	lesson, err := h.lessonRepo.CreateLesson(ctx, userStr, req)
	if err != nil {
		c.JSON(http.StatusInternalServerError, dto.ApiResponse{Status: "error", Message: "Failed to save lesson: " + err.Error()})
		return
	}

	c.JSON(http.StatusOK, dto.ApiResponse{
		Status: "success",
		Data:   lesson,
	})
}

// GetSharedLessonPlan returns a lesson by its share token for student consumption (no auth required)
func (h *DictionaryHandler) GetSharedLessonPlan(c *gin.Context) {
	if h.lessonRepo == nil {
		c.JSON(http.StatusInternalServerError, dto.ApiResponse{Status: "error", Message: "Lesson repository not initialized"})
		return
	}

	shareToken := strings.TrimSpace(c.Param("shareToken"))
	if shareToken == "" {
		c.JSON(http.StatusBadRequest, dto.ApiResponse{Status: "error", Message: "Share token is required"})
		return
	}

	lesson, err := h.lessonRepo.GetByShareToken(c.Request.Context(), shareToken)
	if err != nil {
		c.JSON(http.StatusInternalServerError, dto.ApiResponse{Status: "error", Message: "Failed to query lesson: " + err.Error()})
		return
	}
	if lesson == nil {
		c.JSON(http.StatusNotFound, dto.ApiResponse{Status: "error", Message: "Lesson not found"})
		return
	}

	c.JSON(http.StatusOK, dto.ApiResponse{
		Status: "success",
		Data:   lesson,
	})
}

// GetMyLessons returns all lessons created by the authenticated user
func (h *DictionaryHandler) GetMyLessons(c *gin.Context) {
	if h.lessonRepo == nil {
		c.JSON(http.StatusInternalServerError, dto.ApiResponse{Status: "error", Message: "Lesson repository not initialized"})
		return
	}

	userID, ok := h.getUserId(c)
	if !ok {
		return
	}

	lessons, err := h.lessonRepo.GetByUserID(c.Request.Context(), userID.String())
	if err != nil {
		c.JSON(http.StatusInternalServerError, dto.ApiResponse{Status: "error", Message: "Failed to fetch user lessons: " + err.Error()})
		return
	}

	if lessons == nil {
		lessons = []dto.LessonResponse{}
	}

	c.JSON(http.StatusOK, dto.ApiResponse{
		Status: "success",
		Data:   lessons,
	})
}

// DeleteLessonPlan deletes a lesson owned by the user
func (h *DictionaryHandler) DeleteLessonPlan(c *gin.Context) {
	if h.lessonRepo == nil {
		c.JSON(http.StatusInternalServerError, dto.ApiResponse{Status: "error", Message: "Lesson repository not initialized"})
		return
	}

	userID, ok := h.getUserId(c)
	if !ok {
		return
	}

	lessonID := c.Param("id")
	if lessonID == "" {
		c.JSON(http.StatusBadRequest, dto.ApiResponse{Status: "error", Message: "Lesson ID is required"})
		return
	}

	if err := h.lessonRepo.DeleteByID(c.Request.Context(), lessonID, userID.String()); err != nil {
		c.JSON(http.StatusBadRequest, dto.ApiResponse{Status: "error", Message: err.Error()})
		return
	}

	c.JSON(http.StatusOK, dto.ApiResponse{
		Status:  "success",
		Message: "Lesson deleted successfully",
	})
}

func (h *DictionaryHandler) UpdateLessonPlan(c *gin.Context) {
	if h.lessonRepo == nil {
		c.JSON(http.StatusInternalServerError, dto.ApiResponse{Status: "error", Message: "Lesson repository not initialized"})
		return
	}

	userID, ok := h.getUserId(c)
	if !ok {
		return
	}

	lessonID := c.Param("id")
	if lessonID == "" {
		c.JSON(http.StatusBadRequest, dto.ApiResponse{Status: "error", Message: "Lesson ID is required"})
		return
	}

	ctx, cancel := context.WithTimeout(c.Request.Context(), 9500*time.Millisecond)
	defer cancel()
	req, valid := h.publication(ctx, c)
	if !valid {
		return
	}

	updated, err := h.lessonRepo.UpdateLesson(ctx, lessonID, userID.String(), req)
	if err != nil {
		c.JSON(http.StatusBadRequest, dto.ApiResponse{Status: "error", Message: err.Error()})
		return
	}

	c.JSON(http.StatusOK, dto.ApiResponse{
		Status: "success",
		Data:   updated,
	})
}

// Keep the index nullable on the wire: a missing key must never select option zero.
func (h *DictionaryHandler) publication(ctx context.Context, c *gin.Context) (dto.SaveLessonRequest, bool) {
	var wire struct {
		dto.SaveLessonRequest
		Content *struct {
			dto.LessonPlan
			Questions []struct {
				dto.LessonQuestion
				Index *int `json:"correct_index"`
			} `json:"comprehension_questions" binding:"max=50"`
		} `json:"content" binding:"required"`
	}
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, 512<<10)
	if c.ShouldBindJSON(&wire) != nil || wire.Content == nil || len(wire.Content.Questions) > 50 {
		c.JSON(400, dto.ApiResponse{Status: "error", Message: "Invalid lesson payload"})
		return dto.SaveLessonRequest{}, false
	}
	req := wire.SaveLessonRequest
	req.Content = wire.Content.LessonPlan
	req.Content.ComprehensionQuestions = make([]dto.LessonQuestion, 0, len(wire.Content.Questions))
	for _, item := range wire.Content.Questions {
		if item.Index == nil || len(item.Options) > 8 {
			c.JSON(400, dto.ApiResponse{Status: "error", Message: "Invalid question key or options"})
			return req, false
		}
		q := item.LessonQuestion
		q.CorrectIndex = *item.Index
		req.Content.ComprehensionQuestions = append(req.Content.ComprehensionQuestions, q)
	}
	issue := h.aiService.CheckPublication(ctx, req)
	if issue.Status != "" {
		code := http.StatusUnprocessableEntity
		if issue.Status == "unavailable" {
			code = http.StatusServiceUnavailable
		}
		c.JSON(code, dto.ApiResponse{Status: "error", Message: "Lesson question not verified", Data: issue})
		return req, false
	}
	req.ReviewSource = nil
	return req, true
}

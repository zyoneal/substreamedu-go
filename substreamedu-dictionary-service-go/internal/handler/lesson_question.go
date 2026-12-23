package handler

import (
	"errors"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/dto"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/service"
)

func (h *DictionaryHandler) LessonQuestion(c *gin.Context) {
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, 128<<10)
	var task dto.QuestionTask
	if err := c.ShouldBindJSON(&task); err != nil {
		c.JSON(http.StatusBadRequest, dto.ApiResponse{Status: "error", Message: "Invalid question request"})
		return
	}
	result, err := h.aiService.RunQuestionTask(c.Request.Context(), task)
	if errors.Is(err, service.ErrInvalidQuestion) {
		c.JSON(http.StatusBadRequest, dto.ApiResponse{Status: "error", Message: "Invalid question"})
		return
	}
	if err != nil {
		c.JSON(http.StatusBadGateway, dto.ApiResponse{Status: "error", Message: "Could not verify the question"})
		return
	}
	c.JSON(http.StatusOK, dto.ApiResponse{Status: "success", Data: result})
}

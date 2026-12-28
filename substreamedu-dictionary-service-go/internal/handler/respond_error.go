package handler

import (
	"errors"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/jackc/pgx/v5"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/dto"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/repository"
)

const invalidTextMessage = "Text is too long or has invalid characters"

// respondError keeps 500 for faults of the service: a missing record or text
// that PostgreSQL cannot store is a mistake in the request.
func respondError(c *gin.Context, err error) {
	code, message := http.StatusInternalServerError, err.Error()
	switch {
	case errors.Is(err, pgx.ErrNoRows):
		code, message = http.StatusNotFound, "Not found"
	case errors.Is(err, repository.ErrCardForbidden):
		code, message = http.StatusForbidden, "Forbidden"
	case errors.Is(err, repository.ErrLessonAssigned):
		code = http.StatusBadRequest
	case repository.InvalidText(err):
		code, message = http.StatusBadRequest, invalidTextMessage
	}
	c.JSON(code, dto.ApiResponse{Status: "error", Message: message})
}

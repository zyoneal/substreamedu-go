package handler

import (
	"errors"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/dto"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/repository"
)

// respondError keeps 500 for faults of the service: a missing record or text
// that PostgreSQL cannot store is a mistake in the request.
func respondError(c *gin.Context, err error) {
	code, message := http.StatusInternalServerError, err.Error()
	switch {
	case errors.Is(err, pgx.ErrNoRows):
		code, message = http.StatusNotFound, "Not found"
	case errors.Is(err, repository.ErrCardForbidden):
		code, message = http.StatusForbidden, "Forbidden"
	case invalidText(err):
		code, message = http.StatusBadRequest, "Invalid characters in request"
	}
	c.JSON(code, dto.ApiResponse{Status: "error", Message: message})
}

// invalidText reports text that PostgreSQL cannot store: 22021 is a NUL or
// invalid UTF-8, 22P05 is \u0000 inside JSON.
func invalidText(err error) bool {
	var pgErr *pgconn.PgError
	return errors.As(err, &pgErr) && (pgErr.Code == "22021" || pgErr.Code == "22P05")
}

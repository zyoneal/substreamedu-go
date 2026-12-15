package handler

import (
	"context"
	"errors"
	"net/http"
	"strconv"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/dto"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/repository"
)

// SyncReview accepts a versioned answer or returns its original receipt.
func (h *DictionaryHandler) SyncReview(c *gin.Context) {
	user, ok := h.getUserId(c)
	if !ok {
		return
	}
	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	var req dto.SyncReviewRequest
	if err != nil || id <= 0 || c.ShouldBindJSON(&req) != nil || req.ReviewID == uuid.Nil {
		c.JSON(http.StatusBadRequest, dto.ApiResponse{Status: "error", Message: "Invalid review"})
		return
	}
	ctx, cancel := context.WithTimeout(c.Request.Context(), 8*time.Second)
	defer cancel()
	receipt, err := h.learningService.SyncReview(ctx, user, id, req, h.resolveLocation(c))
	switch {
	case errors.Is(err, repository.ErrReviewConflict), errors.Is(err, pgx.ErrNoRows):
		c.JSON(http.StatusConflict, gin.H{"code": "review_conflict", "message": "Card has changed or is unavailable"})
	case err != nil:
		c.JSON(http.StatusServiceUnavailable, dto.ApiResponse{Status: "error", Message: "Review could not be confirmed"})
	default:
		c.JSON(http.StatusOK, receipt)
	}
}

// ReviewRepeat restores a repeat only while the receipt is current.
func (h *DictionaryHandler) ReviewRepeat(c *gin.Context) {
	user, ok := h.getUserId(c)
	if !ok {
		return
	}
	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	reviewID, parseErr := uuid.Parse(c.Param("reviewId"))
	if err != nil || id <= 0 || parseErr != nil {
		c.Status(http.StatusBadRequest)
		return
	}
	c.Header("Cache-Control", "private, no-store")
	card, err := h.learningService.ReviewRepeat(c.Request.Context(), user, id, reviewID)
	switch {
	case errors.Is(err, pgx.ErrNoRows):
		c.Status(http.StatusNoContent)
	case err != nil:
		c.Status(http.StatusServiceUnavailable)
	default:
		c.JSON(http.StatusOK, card)
	}
}

package handler

import (
	"context"
	"net/http"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/dto"
)

func (h *DictionaryHandler) Encounters(c *gin.Context) {
	c.Header("Cache-Control", "private, no-store")
	uid, ok := h.getUserId(c)
	if !ok {
		return
	}
	term := strings.TrimSpace(c.Query("term"))
	if term == "" || len(term) > 1024 {
		c.JSON(http.StatusBadRequest, dto.ApiResponse{Status: "error", Message: "Invalid term"})
		return
	}
	ctx, cancel := context.WithTimeout(c.Request.Context(), 4*time.Second)
	defer cancel()
	items, err := h.vocabularyService.Encounters(ctx, uid, term)
	if err != nil {
		c.JSON(http.StatusInternalServerError, dto.ApiResponse{Status: "error", Message: "Could not load saved examples"})
		return
	}
	c.JSON(http.StatusOK, dto.ApiResponse{Status: "success", Data: items})
}

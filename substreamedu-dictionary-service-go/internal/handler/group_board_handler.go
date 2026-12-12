package handler

import (
	"bytes"
	"encoding/json"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/dto"
)

const maxGroupBoardSceneBytes = 5 * 1024 * 1024 // 5 MiB ceiling per board

type saveGroupBoardRequest struct {
	Scene json.RawMessage `json:"scene"`
}

func (h *GroupHandler) GetGroupBoard(c *gin.Context) {
	if h.boardRepo == nil {
		c.JSON(http.StatusServiceUnavailable, dto.ApiResponse{Status: "error", Message: "Group board unavailable"})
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

	board, err := h.boardRepo.GetGroupBoard(c.Request.Context(), groupID, userID)
	if err != nil {
		mapGroupError(c, err)
		return
	}

	c.JSON(http.StatusOK, dto.ApiResponse{Status: "success", Data: board})
}

func (h *GroupHandler) SaveGroupBoard(c *gin.Context) {
	if h.boardRepo == nil {
		c.JSON(http.StatusServiceUnavailable, dto.ApiResponse{Status: "error", Message: "Group board unavailable"})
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

	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, maxGroupBoardSceneBytes+1024)
	var req saveGroupBoardRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, dto.ApiResponse{Status: "error", Message: "Invalid board payload or payload exceeds 5 MiB limit"})
		return
	}

	trimmed := bytes.TrimSpace(req.Scene)
	if len(trimmed) == 0 || trimmed[0] != '{' || !json.Valid(trimmed) {
		c.JSON(http.StatusBadRequest, dto.ApiResponse{Status: "error", Message: "Board scene must be a valid JSON object"})
		return
	}
	if len(trimmed) > maxGroupBoardSceneBytes {
		c.JSON(http.StatusRequestEntityTooLarge, dto.ApiResponse{Status: "error", Message: "Board scene exceeds 5 MiB limit"})
		return
	}

	board, err := h.boardRepo.SaveGroupBoard(c.Request.Context(), groupID, userID, json.RawMessage(trimmed))
	if err != nil {
		mapGroupError(c, err)
		return
	}

	c.JSON(http.StatusOK, dto.ApiResponse{Status: "success", Data: board})
}

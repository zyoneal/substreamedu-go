package handler

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/model"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/repository"
)

type fakeGroupBoardRepo struct {
	ownerID   uuid.UUID
	memberIDs map[uuid.UUID]bool
	boards    map[uuid.UUID]*model.GroupBoard
}

func (f *fakeGroupBoardRepo) GetGroupBoard(_ context.Context, groupID, requesterID uuid.UUID) (*model.GroupBoard, error) {
	isOwner := requesterID == f.ownerID
	if !isOwner && !f.memberIDs[requesterID] {
		return nil, repository.ErrGroupForbidden
	}
	if b, ok := f.boards[groupID]; ok {
		cp := *b
		cp.CanEdit = isOwner
		return &cp, nil
	}
	return &model.GroupBoard{
		GroupID: groupID,
		Scene:   json.RawMessage(`{"elements":[],"appState":{},"files":{}}`),
		Version: 0,
		CanEdit: isOwner,
	}, nil
}

func (f *fakeGroupBoardRepo) SaveGroupBoard(_ context.Context, groupID, ownerID uuid.UUID, scene json.RawMessage) (*model.GroupBoard, error) {
	if ownerID != f.ownerID {
		return nil, repository.ErrGroupForbidden
	}
	now := time.Now().UTC()
	nextVer := int64(1)
	if existing, ok := f.boards[groupID]; ok {
		nextVer = existing.Version + 1
	}
	b := &model.GroupBoard{
		GroupID:   groupID,
		Scene:     scene,
		Version:   nextVer,
		UpdatedBy: &ownerID,
		UpdatedAt: &now,
		CanEdit:   true,
	}
	f.boards[groupID] = b
	cp := *b
	return &cp, nil
}

func setupBoardTestRouter(h *GroupHandler, userID string) *gin.Engine {
	gin.SetMode(gin.TestMode)
	r := gin.New()
	r.Use(func(c *gin.Context) {
		if userID != "" {
			c.Set("userID", userID)
		}
		c.Next()
	})
	g := r.Group("/groups")
	g.GET("/:groupId/board", h.GetGroupBoard)
	g.PUT("/:groupId/board", h.SaveGroupBoard)
	return r
}

func TestGroupBoard_TeacherSaveAndStudentReadOnly(t *testing.T) {
	teacherID := uuid.New()
	studentID := uuid.New()
	outsiderID := uuid.New()
	groupID := uuid.New()

	boardRepo := &fakeGroupBoardRepo{
		ownerID:   teacherID,
		memberIDs: map[uuid.UUID]bool{studentID: true},
		boards:    make(map[uuid.UUID]*model.GroupBoard),
	}
	h := NewGroupHandler(nil).WithBoardRepository(boardRepo)

	// 1. Teacher gets empty initial board with canEdit=true
	teacherRouter := setupBoardTestRouter(h, teacherID.String())
	w := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodGet, "/groups/"+groupID.String()+"/board", nil)
	teacherRouter.ServeHTTP(w, req)
	require.Equal(t, http.StatusOK, w.Code)

	var resp struct {
		Status string           `json:"status"`
		Data   model.GroupBoard `json:"data"`
	}
	require.NoError(t, json.Unmarshal(w.Body.Bytes(), &resp))
	assert.Equal(t, int64(0), resp.Data.Version)
	assert.True(t, resp.Data.CanEdit)

	// 2. Teacher saves a board scene
	saveBody := `{"scene":{"elements":[{"id":"el-1","type":"text","text":"Hello"}],"appState":{},"files":{}}}`
	w = httptest.NewRecorder()
	req = httptest.NewRequest(http.MethodPut, "/groups/"+groupID.String()+"/board", bytes.NewBufferString(saveBody))
	req.Header.Set("Content-Type", "application/json")
	teacherRouter.ServeHTTP(w, req)
	require.Equal(t, http.StatusOK, w.Code)
	require.NoError(t, json.Unmarshal(w.Body.Bytes(), &resp))
	assert.Equal(t, int64(1), resp.Data.Version)
	assert.True(t, resp.Data.CanEdit)

	// 3. Student reads saved board -> gets version 1 with canEdit=false
	studentRouter := setupBoardTestRouter(h, studentID.String())
	w = httptest.NewRecorder()
	req = httptest.NewRequest(http.MethodGet, "/groups/"+groupID.String()+"/board", nil)
	studentRouter.ServeHTTP(w, req)
	require.Equal(t, http.StatusOK, w.Code)
	require.NoError(t, json.Unmarshal(w.Body.Bytes(), &resp))
	assert.Equal(t, int64(1), resp.Data.Version)
	assert.False(t, resp.Data.CanEdit)

	// 4. Student attempts to overwrite board -> 403 Forbidden
	w = httptest.NewRecorder()
	req = httptest.NewRequest(http.MethodPut, "/groups/"+groupID.String()+"/board", bytes.NewBufferString(saveBody))
	req.Header.Set("Content-Type", "application/json")
	studentRouter.ServeHTTP(w, req)
	assert.Equal(t, http.StatusForbidden, w.Code)

	// 5. Outsider attempts to read board -> 403 Forbidden
	outsiderRouter := setupBoardTestRouter(h, outsiderID.String())
	w = httptest.NewRecorder()
	req = httptest.NewRequest(http.MethodGet, "/groups/"+groupID.String()+"/board", nil)
	outsiderRouter.ServeHTTP(w, req)
	assert.Equal(t, http.StatusForbidden, w.Code)
}

func TestGroupBoard_RejectsInvalidScenePayload(t *testing.T) {
	teacherID := uuid.New()
	groupID := uuid.New()
	boardRepo := &fakeGroupBoardRepo{
		ownerID:   teacherID,
		memberIDs: map[uuid.UUID]bool{},
		boards:    make(map[uuid.UUID]*model.GroupBoard),
	}
	h := NewGroupHandler(nil).WithBoardRepository(boardRepo)
	r := setupBoardTestRouter(h, teacherID.String())

	// Non-object scene (array)
	w := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodPut, "/groups/"+groupID.String()+"/board", bytes.NewBufferString(`{"scene":[]}`))
	req.Header.Set("Content-Type", "application/json")
	r.ServeHTTP(w, req)
	assert.Equal(t, http.StatusBadRequest, w.Code)

	// Missing scene
	w = httptest.NewRecorder()
	req = httptest.NewRequest(http.MethodPut, "/groups/"+groupID.String()+"/board", bytes.NewBufferString(`{}`))
	req.Header.Set("Content-Type", "application/json")
	r.ServeHTTP(w, req)
	assert.Equal(t, http.StatusBadRequest, w.Code)
}

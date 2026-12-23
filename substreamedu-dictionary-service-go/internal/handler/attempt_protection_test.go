package handler

import (
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/require"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/repository"
)

func TestAttemptDeletionConflict(t *testing.T) {
	for _, handle := range []func(*gin.Context, error){mapAssignmentError, mapGroupError} {
		rec := httptest.NewRecorder()
		c, _ := gin.CreateTestContext(rec)
		handle(c, repository.ErrAttemptsExist)
		require.Equal(t, http.StatusConflict, rec.Code)
	}
}

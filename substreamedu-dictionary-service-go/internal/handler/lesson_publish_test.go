package handler

import (
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/require"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/repository"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/service"
)

func TestBlockUnreviewedPublication(t *testing.T) {
	h := &DictionaryHandler{lessonRepo: repository.NewLessonRepository(nil), aiService: &service.AIService{}}
	for _, method := range []string{"POST", "PATCH"} {
		for _, key := range []string{"", `,"correct_index":0`} {
			w := httptest.NewRecorder()
			c, _ := gin.CreateTestContext(w)
			c.Set("userID", "e653b33b-8ef8-4396-aaba-48c88a3f1a23")
			c.Params = gin.Params{{Key: "id", Value: "5b0c3f0e-6d0f-4c53-9a53-0f1f7d1b2c3d"}}
			c.Request = httptest.NewRequest(method, "/lessons", strings.NewReader(`{"title":"Trip","content":{"comprehension_questions":[{"question":"Where?","options":["A","B"],"status":"verified"`+key+`}]}}`))
			if method == "POST" {
				h.SaveLessonPlan(c)
			} else {
				h.UpdateLessonPlan(c)
			}
			if key == "" {
				require.Equal(t, 400, w.Code)
			} else {
				require.Equal(t, 422, w.Code)
			}
		}
	}
}

func TestPublishWithoutQuizPreservesContentOnly(t *testing.T) {
	w := httptest.NewRecorder()
	c, _ := gin.CreateTestContext(w)
	c.Request = httptest.NewRequest("POST", "/lessons", strings.NewReader(`{"title":"Reading","target_level":"B1","review_source":[{"text":"private passage"}],"content":{"title":"Reading","summary":"Synopsis","vocabulary":[{"word":"walk"}]}}`))
	req, ok := (&DictionaryHandler{}).publication(c.Request.Context(), c)
	require.True(t, ok)
	require.Nil(t, req.ReviewSource)
	require.Equal(t, "Reading", req.Title)
	require.Equal(t, "B1", req.TargetLevel)
	require.Equal(t, "Synopsis", req.Content.Summary)
	require.Len(t, req.Content.Vocabulary, 1)
	require.Equal(t, "walk", req.Content.Vocabulary[0].Word)
}

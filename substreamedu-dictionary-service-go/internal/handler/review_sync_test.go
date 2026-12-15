package handler

import (
	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestSyncReviewValidation(t *testing.T) {
	const valid = `{"reviewId":"f32a24ba-9518-4a21-9a7a-f51c25752318","rating":"remember","responseTimeMs":501,"expectedReviews":0}`
	for _, tc := range []struct {
		body string
		auth bool
		code int
	}{
		{valid, false, 401}, {strings.Replace(valid, "remember", "bad", 1), true, 400},
		{strings.Replace(valid, "501", "0", 1), true, 400}, {strings.Replace(valid, "f32a", "", 1), true, 400},
		{strings.Replace(valid, `,"expectedReviews":0`, "", 1), true, 400},
	} {
		w := httptest.NewRecorder()
		c, _ := gin.CreateTestContext(w)
		c.Params = gin.Params{{Key: "id", Value: "1"}}
		c.Request = httptest.NewRequestWithContext(t.Context(), "POST", "/", strings.NewReader(tc.body))
		if tc.auth {
			c.Set("userID", uuid.NewString())
		}
		new(DictionaryHandler).SyncReview(c)
		if w.Code != tc.code {
			t.Fatalf("got %d for %s", w.Code, tc.body)
		}
	}
}

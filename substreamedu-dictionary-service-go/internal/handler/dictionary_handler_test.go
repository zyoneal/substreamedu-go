package handler

import (
	"bytes"
	"context"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/stretchr/testify/assert"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/client"
	"go.uber.org/zap"
)

func init() {
	gin.SetMode(gin.TestMode)
}

func TestAIGeneration_ValidationAndTimeout(t *testing.T) {
	h := &DictionaryHandler{}

	t.Run("GenerateTextByLevel returns 400 on invalid JSON", func(t *testing.T) {
		w := httptest.NewRecorder()
		c, _ := gin.CreateTestContext(w)
		c.Request, _ = http.NewRequest("POST", "/generate-text", bytes.NewBufferString("invalid json"))
		c.Request.Header.Set("Content-Type", "application/json")

		h.GenerateTextByLevel(c)
		assert.Equal(t, http.StatusBadRequest, w.Code)
	})

	t.Run("GenerateCohesiveText returns 400 on invalid JSON", func(t *testing.T) {
		w := httptest.NewRecorder()
		c, _ := gin.CreateTestContext(w)
		c.Request, _ = http.NewRequest("POST", "/generate-cohesive", bytes.NewBufferString("invalid json"))
		c.Request.Header.Set("Content-Type", "application/json")

		h.GenerateCohesiveText(c)
		assert.Equal(t, http.StatusBadRequest, w.Code)
	})

	t.Run("GenerateQuestions returns 400 on invalid JSON", func(t *testing.T) {
		w := httptest.NewRecorder()
		c, _ := gin.CreateTestContext(w)
		c.Request, _ = http.NewRequest("POST", "/generate-questions", bytes.NewBufferString("invalid json"))
		c.Request.Header.Set("Content-Type", "application/json")

		h.GenerateQuestions(c)
		assert.Equal(t, http.StatusBadRequest, w.Code)
	})

	t.Run("GenerateSessionSummary returns 400 on invalid JSON", func(t *testing.T) {
		w := httptest.NewRecorder()
		c, _ := gin.CreateTestContext(w)
		c.Request, _ = http.NewRequest("POST", "/session-summary", bytes.NewBufferString("invalid json"))
		c.Request.Header.Set("Content-Type", "application/json")

		h.GenerateSessionSummary(c)
		assert.Equal(t, http.StatusBadRequest, w.Code)
	})

	t.Run("GeneratePracticeExercises returns 400 on invalid JSON", func(t *testing.T) {
		w := httptest.NewRecorder()
		c, _ := gin.CreateTestContext(w)
		c.Request, _ = http.NewRequest("POST", "/practice/generate-exercises", bytes.NewBufferString("invalid json"))
		c.Request.Header.Set("Content-Type", "application/json")

		h.GeneratePracticeExercises(c)
		assert.Equal(t, http.StatusBadRequest, w.Code)
	})

	t.Run("EvaluateSentence returns 400 on invalid JSON", func(t *testing.T) {
		w := httptest.NewRecorder()
		c, _ := gin.CreateTestContext(w)
		c.Request, _ = http.NewRequest("POST", "/practice/evaluate-sentence", bytes.NewBufferString("invalid json"))
		c.Request.Header.Set("Content-Type", "application/json")

		h.EvaluateSentence(c)
		assert.Equal(t, http.StatusBadRequest, w.Code)
	})

	t.Run("EvaluateSentence returns 400 when neither word nor words are supplied", func(t *testing.T) {
		w := httptest.NewRecorder()
		c, _ := gin.CreateTestContext(w)
		c.Request, _ = http.NewRequestWithContext(context.Background(), http.MethodPost, "/practice/evaluate-sentence", bytes.NewBufferString(`{"sentence":"Hello world"}`))
		c.Request.Header.Set("Content-Type", "application/json")

		h.EvaluateSentence(c)
		assert.Equal(t, http.StatusBadRequest, w.Code)
	})

	t.Run("EvaluateSentence returns 400 when more than 5 target words are supplied", func(t *testing.T) {
		w := httptest.NewRecorder()
		c, _ := gin.CreateTestContext(w)
		c.Request, _ = http.NewRequestWithContext(context.Background(), http.MethodPost, "/practice/evaluate-sentence", bytes.NewBufferString(`{"sentence":"a b c d e f","words":[{"word":"a"},{"word":"b"},{"word":"c"},{"word":"d"},{"word":"e"},{"word":"f"}]}`))
		c.Request.Header.Set("Content-Type", "application/json")

		h.EvaluateSentence(c)
		assert.Equal(t, http.StatusBadRequest, w.Code)
	})
}

func TestDictionary_GuestAllowed(t *testing.T) {
	h := &DictionaryHandler{}

	t.Run("GetAllLexemes unauthenticated guest gets 200 OK and empty items", func(t *testing.T) {
		w := httptest.NewRecorder()
		c, _ := gin.CreateTestContext(w)
		c.Request, _ = http.NewRequest("GET", "/resources/items", nil)

		h.GetAllLexemes(c)
		assert.Equal(t, http.StatusOK, w.Code, "Guest request to GetAllLexemes must return 200 OK, not 401 Unauthorized")
	})

	t.Run("GetAllLexemesLight unauthenticated guest gets 200 OK and empty items", func(t *testing.T) {
		w := httptest.NewRecorder()
		c, _ := gin.CreateTestContext(w)
		c.Request, _ = http.NewRequest("GET", "/resources/items/light", nil)

		h.GetAllLexemesLight(c)
		assert.Equal(t, http.StatusOK, w.Code, "Guest request to GetAllLexemesLight must return 200 OK, not 401 Unauthorized")
	})

	t.Run("GetByResource unauthenticated guest gets 200 OK and empty items", func(t *testing.T) {
		w := httptest.NewRecorder()
		c, _ := gin.CreateTestContext(w)
		c.Params = gin.Params{{Key: "name", Value: "demo-video"}}
		c.Request, _ = http.NewRequest("GET", "/resources/demo-video/items", nil)

		h.GetByResource(c)
		assert.Equal(t, http.StatusOK, w.Code, "Guest request to GetByResource must return 200 OK, not 401 Unauthorized")
	})

	t.Run("GetAllGroups unauthenticated guest gets 200 OK and empty groups", func(t *testing.T) {
		w := httptest.NewRecorder()
		c, _ := gin.CreateTestContext(w)
		c.Request, _ = http.NewRequest("GET", "/resources", nil)

		h.GetAllGroups(c)
		assert.Equal(t, http.StatusOK, w.Code, "Guest request to GetAllGroups must return 200 OK, not 401 Unauthorized")
	})

	t.Run("GetDailyCards unauthenticated guest gets 200 OK and empty cards", func(t *testing.T) {
		w := httptest.NewRecorder()
		c, _ := gin.CreateTestContext(w)
		c.Request, _ = http.NewRequest("GET", "/srs/today", nil)

		h.GetDailyCards(c)
		assert.Equal(t, http.StatusOK, w.Code, "Guest request to GetDailyCards must return 200 OK, not 401 Unauthorized")
	})

	t.Run("GetStreak unauthenticated guest gets 200 OK and 0 streak", func(t *testing.T) {
		w := httptest.NewRecorder()
		c, _ := gin.CreateTestContext(w)
		c.Request, _ = http.NewRequest("GET", "/streak", nil)

		h.GetStreak(c)
		assert.Equal(t, http.StatusOK, w.Code, "Guest request to GetStreak must return 200 OK, not 401 Unauthorized")
	})

	t.Run("GetDictionaryStats unauthenticated guest gets 200 OK and empty stats", func(t *testing.T) {
		w := httptest.NewRecorder()
		c, _ := gin.CreateTestContext(w)
		c.Request, _ = http.NewRequest("GET", "/srs/stats", nil)

		h.GetDictionaryStats(c)
		assert.Equal(t, http.StatusOK, w.Code, "Guest request to GetDictionaryStats must return 200 OK, not 401 Unauthorized")
	})
}

func TestAnkiExportLimitAllowsLargeDictionaries(t *testing.T) {
	assert.True(t, maxAnkiExportCards == 0 || maxAnkiExportCards >= 25000, "maxAnkiExportCards should not artificially block dictionaries > 2,500 words")
}

func TestCheckLimit_PremiumAndIAMFailure(t *testing.T) {
	iamFailServer := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusInternalServerError)
	}))
	defer iamFailServer.Close()

	h := &DictionaryHandler{
		iamClient:          client.NewIAMClient(iamFailServer.URL, "", zap.NewNop()),
		enforceUsageLimits: true,
	}
	userID := uuid.New()

	t.Run("JWT isPremium=true bypasses IAM usage check even if IAM errors", func(t *testing.T) {
		w := httptest.NewRecorder()
		c, _ := gin.CreateTestContext(w)
		c.Request, _ = http.NewRequest("POST", "/translation/prod", nil)
		c.Set("isPremium", true)

		allowed := h.checkLimit(c, userID, "translation")
		assert.True(t, allowed, "Premium user with isPremium=true in JWT must not be blocked")
		assert.Equal(t, http.StatusOK, w.Code)
	})

	t.Run("IAM failure returns 503 Service Unavailable instead of 403 Forbidden", func(t *testing.T) {
		w := httptest.NewRecorder()
		c, _ := gin.CreateTestContext(w)
		c.Request, _ = http.NewRequest("POST", "/translation/prod", nil)

		allowed := h.checkLimit(c, userID, "translation")
		assert.False(t, allowed)
		assert.Equal(t, http.StatusServiceUnavailable, w.Code, "IAM failure must not return 403 Forbidden which triggers paywall modal")
	})
}

func TestCheckLimit_FeatureFlag(t *testing.T) {
	iamOverLimitServer := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write([]byte(`{"success":true,"data":{"isPremium":false,"translationCount":150,"savedWordsCount":80}}`))
	}))
	defer iamOverLimitServer.Close()

	userID := uuid.New()

	t.Run("ENFORCE_USAGE_LIMITS=false allows free user over quota during beta", func(t *testing.T) {
		h := (&DictionaryHandler{
			iamClient: client.NewIAMClient(iamOverLimitServer.URL, "", zap.NewNop()),
		}).WithEnforceUsageLimits(false)

		w := httptest.NewRecorder()
		c, _ := gin.CreateTestContext(w)
		c.Request, _ = http.NewRequestWithContext(context.Background(), http.MethodPost, "/translation/prod", nil)

		assert.True(t, h.checkLimit(c, userID, "translation"))
		assert.True(t, h.checkLimit(c, userID, "save"))
		assert.Equal(t, http.StatusOK, w.Code)
	})

	t.Run("ENFORCE_USAGE_LIMITS=true blocks free user over translation and save quotas with 403", func(t *testing.T) {
		h := (&DictionaryHandler{
			iamClient: client.NewIAMClient(iamOverLimitServer.URL, "", zap.NewNop()),
		}).WithEnforceUsageLimits(true)

		w1 := httptest.NewRecorder()
		c1, _ := gin.CreateTestContext(w1)
		c1.Request, _ = http.NewRequestWithContext(context.Background(), http.MethodPost, "/translation/prod", nil)
		assert.False(t, h.checkLimit(c1, userID, "translation"))
		assert.Equal(t, http.StatusForbidden, w1.Code)

		w2 := httptest.NewRecorder()
		c2, _ := gin.CreateTestContext(w2)
		c2.Request, _ = http.NewRequestWithContext(context.Background(), http.MethodPost, "/add-word", nil)
		assert.False(t, h.checkLimit(c2, userID, "save"))
		assert.Equal(t, http.StatusForbidden, w2.Code)
	})
}

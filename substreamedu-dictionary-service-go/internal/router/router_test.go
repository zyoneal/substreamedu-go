package router_test

import (
	"bytes"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"
	"github.com/stretchr/testify/assert"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/handler"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/middleware"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/router"
	"go.uber.org/zap"
)

func TestRouter_RoutesRegistered(t *testing.T) {
	gin.SetMode(gin.TestMode)
	r := gin.New()

	dh := &handler.DictionaryHandler{}
	gh := &handler.GroupHandler{}
	ah := &handler.AdminHandler{}
	hh := &handler.HealthHandler{}
	logger := zap.NewNop()
	rateLimiter := middleware.NewRateLimiter(100, time.Minute)

	router.Setup(r, "/api", dh, gh, ah, hh, logger, "test-secret", "test-internal-key", rateLimiter, func(c *gin.Context) {
		if c.GetString("userID") == "" {
			c.AbortWithStatus(http.StatusTooManyRequests)
		}
	})

	t.Run("every AI route applies the guest quota", func(t *testing.T) {
		for _, path := range []string{
			"/subtitles/generate-text", "/dictionary/translation/prod", "/dictionary/generate-text",
			"/dictionary/generate-cohesive", "/dictionary/generate-questions", "/dictionary/session-summary",
			"/dictionary/practice/generate-exercises", "/dictionary/practice/evaluate-sentence",
			"/dictionary/grammar/analyze", "/dictionary/lessons/generate", "/dictionary/lessons/questions", "/dictionary/lessons",
		} {
			w := httptest.NewRecorder()
			r.ServeHTTP(w, httptest.NewRequestWithContext(t.Context(), http.MethodPost, "/api"+path, nil))
			assert.Equal(t, http.StatusTooManyRequests, w.Code, path)
		}
	})

	t.Run("personal homework requires user JWT even for internal callers", func(t *testing.T) {
		base := "/api/dictionary/assignments/" + uuid.NewString()
		review := base + "/reviews/" + uuid.NewString()
		for _, route := range []struct{ method, path string }{{"GET", review}, {"PUT", review}, {"POST", base + "/open"}, {"POST", base + "/submit"}} {
			req := httptest.NewRequest(route.method, route.path, nil)
			req.Header.Set("X-Internal-Service-Key", "test-internal-key")
			req.Header.Set("X-User-Id", uuid.NewString())
			w := httptest.NewRecorder()
			r.ServeHTTP(w, req)
			assert.Equal(t, http.StatusUnauthorized, w.Code, route.path)
		}
	})

	t.Run("written practice rejects multipart", func(t *testing.T) {
		req := httptest.NewRequestWithContext(t.Context(), http.MethodPost, "/api/dictionary/practice/evaluate-sentence", bytes.NewBufferString("data"))
		req.Header.Set("Content-Type", "multipart/form-data; boundary=test")
		w := httptest.NewRecorder()
		r.ServeHTTP(w, req)
		assert.Equal(t, http.StatusUnsupportedMediaType, w.Code)
	})

	routes := r.Routes()
	routeMap := make(map[string]string)
	for _, route := range routes {
		routeMap[route.Method+":"+route.Path] = route.Handler
	}

	assert.NotContains(t, routeMap, "POST:/api/dictionary/practice/voice-evaluate")
	assert.Contains(t, routeMap, "POST:/api/dictionary/practice/evaluate-sentence")

	// Verify crucial routes exist
	assert.Contains(t, routeMap, "GET:/api/dictionary/resources/items/light")
	assert.Contains(t, routeMap, "GET:/api/dictionary/resources/items")
	assert.Contains(t, routeMap, "GET:/api/dictionary/resources/:name/items")
	assert.Contains(t, routeMap, "GET:/api/dictionary/srs/stats")
	assert.Contains(t, routeMap, "GET:/api/dictionary/srs/today")
	assert.Contains(t, routeMap, "GET:/api/dictionary/groups")
	assert.Contains(t, routeMap, "POST:/api/dictionary/groups")
	assert.Contains(t, routeMap, "POST:/api/dictionary/groups/join")
	assert.Contains(t, routeMap, "GET:/api/dictionary/groups/:groupId")
	assert.Contains(t, routeMap, "GET:/api/dictionary/groups/:groupId/board")
	assert.Contains(t, routeMap, "PUT:/api/dictionary/groups/:groupId/board")
	assert.Contains(t, routeMap, "POST:/api/dictionary/groups/:groupId/word-sets/words")

	// Verify request dispatching for items/light matches (even if unauthenticated/empty context)
	w := httptest.NewRecorder()
	req, _ := http.NewRequest("GET", "/api/dictionary/resources/items/light?limit=10000", bytes.NewReader([]byte{}))
	r.ServeHTTP(w, req)
	// Shouldn't be 404
	assert.NotEqual(t, http.StatusNotFound, w.Code)

	w = httptest.NewRecorder()
	r.ServeHTTP(w, httptest.NewRequest(http.MethodGet, "/api/dictionary/resources/items/encounters?term=put", nil))
	assert.Equal(t, http.StatusUnauthorized, w.Code)
}

func TestRouter_AIMinuteLimits(t *testing.T) {
	gin.SetMode(gin.TestMode)
	r := gin.New()
	const passed = http.StatusTeapot
	router.Setup(r, "/api", &handler.DictionaryHandler{}, &handler.GroupHandler{}, &handler.AdminHandler{}, &handler.HealthHandler{},
		zap.NewNop(), "test-secret", "test-internal-key", middleware.NewRateLimiter(10000, time.Minute),
		func(c *gin.Context) { c.AbortWithStatus(passed) })

	newToken := func() string {
		token, err := jwt.NewWithClaims(jwt.SigningMethodHS256, middleware.Claims{ID: uuid.NewString()}).SignedString([]byte("test-secret"))
		if err != nil {
			t.Fatal(err)
		}
		return token
	}
	send := func(token, method, path string) int {
		req := httptest.NewRequestWithContext(t.Context(), method, "/api"+path, nil)
		req.Header.Set("Authorization", "Bearer "+token)
		w := httptest.NewRecorder()
		r.ServeHTTP(w, req)
		return w.Code
	}

	busy, other := newToken(), newToken()
	for i := range 20 {
		assert.Equal(t, passed, send(busy, http.MethodPost, "/dictionary/generate-text"), "AI request %d", i+1)
	}
	for _, route := range []struct{ method, path string }{
		{"POST", "/subtitles/generate-text"}, {"POST", "/dictionary/generate-text"},
		{"POST", "/dictionary/generate-cohesive"}, {"POST", "/dictionary/generate-questions"},
		{"POST", "/dictionary/session-summary"}, {"POST", "/dictionary/practice/generate-exercises"},
		{"POST", "/dictionary/practice/evaluate-sentence"}, {"POST", "/dictionary/grammar/analyze"},
		{"POST", "/dictionary/lessons/generate"}, {"POST", "/dictionary/lessons/questions"},
		{"POST", "/dictionary/lessons"}, {"POST", "/dictionary/categorize"},
		{"PATCH", "/dictionary/lessons/" + uuid.NewString()},
	} {
		assert.Equal(t, http.StatusTooManyRequests, send(busy, route.method, route.path), route.path)
	}
	assert.Equal(t, passed, send(other, http.MethodPost, "/dictionary/generate-text"), "accounts have separate budgets")

	for i := range 60 {
		assert.Equal(t, passed, send(busy, http.MethodPost, "/dictionary/translation/prod"), "translation %d", i+1)
	}
	assert.Equal(t, http.StatusTooManyRequests, send(busy, http.MethodPost, "/dictionary/translation/prod"))
}

func TestRouter_CollectionNameWithSlash(t *testing.T) {
	gin.SetMode(gin.TestMode)
	r := gin.New()
	var route, name string
	r.Use(func(c *gin.Context) {
		route, name = c.FullPath(), c.Param("name")+c.Param("category")
		c.AbortWithStatus(http.StatusTeapot)
	})
	router.Setup(r, "/api", &handler.DictionaryHandler{}, &handler.GroupHandler{}, &handler.AdminHandler{}, &handler.HealthHandler{},
		zap.NewNop(), "test-secret", "test-internal-key", middleware.NewRateLimiter(100, time.Minute), func(*gin.Context) {})

	for _, tc := range []struct{ method, path, route, name string }{
		{"GET", "/resources/AC%2FDC/items", "/resources/:name/items", "AC/DC"},
		{"GET", "/resources/AC%2FDC/export/anki", "/resources/:name/export/anki", "AC/DC"},
		{"DELETE", "/resources/AC%2FDC", "/resources/:name", "AC/DC"},
		{"DELETE", "/resources/AC%2FDC/items/7", "/resources/:name/items/:id", "AC/DC"},
		{"GET", "/resources/yt%3Aabc/items", "/resources/:name/items", "yt:abc"},
		{"GET", "/resources/C%2B%2B%20100%25/items", "/resources/:name/items", "C++ 100%"},
		{"GET", "/categories/Food%20%26%20Dining/items", "/categories/:category/items", "Food & Dining"},
	} {
		route, name = "", ""
		r.ServeHTTP(httptest.NewRecorder(), httptest.NewRequestWithContext(t.Context(), tc.method, "/api/dictionary"+tc.path, nil))
		assert.Equal(t, "/api/dictionary"+tc.route, route, tc.path)
		assert.Equal(t, tc.name, name, tc.path)
	}
}

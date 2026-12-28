package repository_test

import (
	"net/http"
	"net/http/httptest"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/handler"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/middleware"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/repository"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/router"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/service"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/service/fsrs"
	"go.uber.org/zap"
)

func init() { repository.CheckRequestErrors = checkRequestErrors }

// A mistake in a request is answered with 4xx, never with 500.
func checkRequestErrors(t *testing.T, dsn string) {
	db, err := pgxpool.New(t.Context(), dsn)
	require.NoError(t, err)
	defer db.Close()
	logger := zap.NewNop()
	words := repository.NewDictionaryRepository(db)
	learning := service.NewLearningService(words, service.NewOutboxService(repository.NewOutboxRepository(db), logger),
		fsrs.NewEngine(fsrs.RealClock{}), db, nil, nil, logger)
	vocabulary := service.NewVocabularyService(words, learning, nil, nil, logger)
	dh := handler.NewDictionaryHandler(vocabulary, learning, nil, nil, nil, repository.NewLessonRepository(db), nil)

	gin.SetMode(gin.TestMode)
	r := gin.New()
	router.Setup(r, "/api", dh, nil, &handler.AdminHandler{}, &handler.HealthHandler{}, logger, "test-secret", "",
		middleware.NewRateLimiter(1000, time.Minute), func(*gin.Context) {})

	var foreign int64
	require.NoError(t, db.QueryRow(t.Context(), `INSERT INTO dictionary
		(user_id, resource_name, highlighted_text, translated_text, transcription, context, status)
		VALUES ($1, 'book', 'rain', 'дощ', '', '', 'new') RETURNING id`, uuid.New()).Scan(&foreign))
	card := strconv.FormatInt(foreign, 10)
	user := uuid.NewString()
	token, err := jwt.NewWithClaims(jwt.SigningMethodHS256, middleware.Claims{ID: user}).SignedString([]byte("test-secret"))
	require.NoError(t, err)
	var own string
	require.NoError(t, db.QueryRow(t.Context(), `INSERT INTO lessons (user_id, share_token, title, target_level, content)
		VALUES ($1, $2, 'a', 'B1', '{}') RETURNING id`, user, uuid.NewString()[:24]).Scan(&own))

	const missing = "9000000000"
	review, edit := `{"rating":"remember","responseTimeMs":800}`, `{"translatedText":"злива"}`
	for _, tc := range []struct {
		method, path, body string
		want               int
	}{
		{"GET", "/lessons/share/%00x", "", http.StatusBadRequest},
		{"GET", "/lessons/share/%FFx", "", http.StatusBadRequest},
		{"GET", "/lessons/share/unknown", "", http.StatusNotFound},
		{"GET", "/resources/%00/items", "", http.StatusBadRequest},
		{"GET", "/resources/%2500/items", "", http.StatusBadRequest},
		{"GET", "/srs/today?resource=%00", "", http.StatusBadRequest},
		{"POST", "/item/" + missing + "/review2", review, http.StatusNotFound},
		{"POST", "/item/" + card + "/review2", review, http.StatusForbidden},
		{"PATCH", "/items/" + missing, edit, http.StatusNotFound},
		{"PATCH", "/items/" + card, edit, http.StatusForbidden},
		{"DELETE", "/resources/book/items/" + missing, "", http.StatusNotFound},
		{"DELETE", "/resources/book/items/" + card, "", http.StatusForbidden},
		{"GET", "/resources/items/encounters?term=a%00b", "", http.StatusBadRequest},
		{"POST", "/translated", `{"highlightedText":"rain","translation":"дощ","context":"rain","resourceName":"` + strings.Repeat("x", 300) + `"}`, http.StatusBadRequest},
		{"POST", "/translated", `{"highlightedText":"rain","translation":"дощ","context":"rain","resourceName":"a\u0000"}`, http.StatusBadRequest},
		{"PATCH", "/lessons/" + own, `{"title":"a\u0000","content":{}}`, http.StatusBadRequest},
		{"PATCH", "/lessons/" + uuid.NewString(), `{"title":"a","content":{}}`, http.StatusNotFound},
		{"DELETE", "/lessons/bad-id", "", http.StatusBadRequest},
		{"DELETE", "/lessons/" + uuid.NewString(), "", http.StatusNotFound},
		{"DELETE", "/resources/%00", "", http.StatusBadRequest},
	} {
		req := httptest.NewRequestWithContext(t.Context(), tc.method, "/api/dictionary"+tc.path, strings.NewReader(tc.body))
		req.Header.Set("Content-Type", "application/json")
		// The lesson link is public.
		if !strings.HasPrefix(tc.path, "/lessons/share/") {
			req.Header.Set("Authorization", "Bearer "+token)
		}
		w := httptest.NewRecorder()
		r.ServeHTTP(w, req)
		assert.Equal(t, tc.want, w.Code, "%s %s: %s", tc.method, tc.path, w.Body)
		assert.NotContains(t, w.Body.String(), "SQLSTATE", tc.path)
		// The request must reach the database, not fail on validation.
		if tc.want == http.StatusBadRequest && !strings.HasSuffix(tc.path, "bad-id") {
			assert.Contains(t, w.Body.String(), "invalid characters", tc.path)
		}
	}
}

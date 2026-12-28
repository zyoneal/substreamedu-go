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

func init() {
	repository.CheckRequestErrors = checkRequestErrors
	repository.CheckImportExport = checkImportExport
}

func testRouter(db *pgxpool.Pool) http.Handler {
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
	return r
}

// A mistake in a request is answered with 4xx, never with 500.
func checkRequestErrors(t *testing.T, dsn string) {
	db, err := pgxpool.New(t.Context(), dsn)
	require.NoError(t, err)
	defer db.Close()
	r := testRouter(db)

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
		{"GET", "/resources/%00/export/csv", "", http.StatusBadRequest},
		{"POST", "/import", `{"resourceName":"a\u0000","items":[{"word":"rain"}]}`, http.StatusBadRequest},
		{"POST", "/import", `{"resourceName":"` + strings.Repeat("x", 300) + `","items":[{"word":"rain"}]}`, http.StatusBadRequest},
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

// Import and CSV export must not report success when the database fails.
func checkImportExport(t *testing.T, dsn string) {
	db, err := pgxpool.New(t.Context(), dsn)
	require.NoError(t, err)
	defer db.Close()
	user := uuid.NewString()
	token, err := jwt.NewWithClaims(jwt.SigningMethodHS256, middleware.Claims{ID: user}).SignedString([]byte("test-secret"))
	require.NoError(t, err)
	call := func(h http.Handler, method, path, body string) *httptest.ResponseRecorder {
		req := httptest.NewRequestWithContext(t.Context(), method, "/api/dictionary"+path, strings.NewReader(body))
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("Authorization", "Bearer "+token)
		w := httptest.NewRecorder()
		h.ServeHTTP(w, req)
		return w
	}
	cards := func(word string) (n int) {
		require.NoError(t, db.QueryRow(t.Context(), "SELECT count(*) FROM dictionary WHERE user_id=$1 AND highlighted_text=$2", user, word).Scan(&n))
		return n
	}
	r := testRouter(db)

	// The second card of "sun" fails: the word must not stay with one card.
	_, err = db.Exec(t.Context(), `
		CREATE FUNCTION fail_sun() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'disk full' USING ERRCODE = '53100'; END $$;
		CREATE TRIGGER fail_sun BEFORE INSERT ON dictionary FOR EACH ROW
			WHEN (NEW.highlighted_text = 'sun' AND NEW.card_type = 1) EXECUTE FUNCTION fail_sun();`)
	require.NoError(t, err)
	words := `{"resourceName":"trip","items":[{"word":"rain","translation":"дощ"},{"word":"sun"}]}`
	w := call(r, "POST", "/import", words)
	assert.Equal(t, http.StatusInternalServerError, w.Code, w.Body)
	assert.Equal(t, 2, cards("rain"))
	assert.Equal(t, 0, cards("sun"))
	sun := `{"highlightedText":"sun","translation":"сонце","context":"sun","resourceName":"trip"}`
	assert.Equal(t, http.StatusInternalServerError, call(r, "POST", "/translated", sun).Code)
	assert.Equal(t, 0, cards("sun"))

	_, err = db.Exec(t.Context(), "DROP TRIGGER fail_sun ON dictionary; DROP FUNCTION fail_sun()")
	require.NoError(t, err)
	w = call(r, "POST", "/import", words)
	assert.Equal(t, http.StatusCreated, w.Code)
	assert.JSONEq(t, `{"status":"success","message":"","data":{"importedCount":1,"skippedCount":1}}`, w.Body.String())
	assert.Equal(t, 2, cards("sun"))

	// An edit of a saved word that cannot be stored is not a success either.
	longImage := `{"highlightedText":"sun","translation":"сонце","context":"sun","resourceName":"trip","imageUrl":"` + strings.Repeat("x", 300) + `"}`
	assert.Equal(t, http.StatusBadRequest, call(r, "POST", "/translated", longImage).Code)
	w = call(r, "POST", "/translated", sun)
	assert.Equal(t, http.StatusCreated, w.Code, w.Body)
	assert.Equal(t, 2, cards("sun"))
	assert.Equal(t, http.StatusCreated, call(r, "POST", "/translated", strings.ReplaceAll(sun, `"sun"`, `"moon"`)).Code)
	assert.Equal(t, 2, cards("moon"))

	// One bad row does not stop the others.
	w = call(r, "POST", "/import", `{"resourceName":"trip","items":[{"word":"a\u0000"},{"word":"wind"}]}`)
	assert.Equal(t, http.StatusCreated, w.Code)
	assert.JSONEq(t, `{"status":"success","message":"","data":{"importedCount":1,"skippedCount":1}}`, w.Body.String())

	w = call(r, "GET", "/resources/trip/export/csv", "")
	assert.Equal(t, http.StatusOK, w.Code)
	assert.Contains(t, w.Header().Get("Content-Type"), "text/csv")
	assert.Contains(t, w.Body.String(), "rain;дощ;")

	broken, err := pgxpool.New(t.Context(), dsn)
	require.NoError(t, err)
	broken.Close()
	r = testRouter(broken)
	assert.Equal(t, http.StatusInternalServerError, call(r, "POST", "/import", words).Code)
	assert.Equal(t, http.StatusInternalServerError, call(r, "POST", "/translated", sun).Code)
	for _, path := range []string{"/export/csv", "/resources/trip/export/csv"} {
		w = call(r, "GET", path, "")
		assert.Equal(t, http.StatusInternalServerError, w.Code, path)
		assert.Contains(t, w.Header().Get("Content-Type"), "application/json", path)
		assert.Empty(t, w.Header().Get("Content-Disposition"), path)
	}
}

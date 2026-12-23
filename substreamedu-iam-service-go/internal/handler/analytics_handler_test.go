package handler

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/substreamedu/substreamedu-iam-service/internal/config"
	"github.com/substreamedu/substreamedu-iam-service/internal/middleware"
	"github.com/substreamedu/substreamedu-iam-service/internal/model"
	"github.com/substreamedu/substreamedu-iam-service/internal/service"
	"go.uber.org/zap"
)

type mockAnalyticsRepo struct {
	events []model.AnalyticsEvent
	seen   map[string]bool
}

func newMockAnalyticsRepo() *mockAnalyticsRepo {
	return &mockAnalyticsRepo{
		events: make([]model.AnalyticsEvent, 0),
		seen:   make(map[string]bool),
	}
}

func (m *mockAnalyticsRepo) RecordEvent(_ context.Context, input model.RecordEventInput) error {
	if input.DedupKey != nil && *input.DedupKey != "" {
		if m.seen[*input.DedupKey] {
			return nil
		}
		m.seen[*input.DedupKey] = true
	}
	m.events = append(m.events, model.AnalyticsEvent{
		ID:          int64(len(m.events) + 1),
		EventName:   input.EventName,
		UserID:      input.UserID,
		AnonymousID: input.AnonymousID,
		DedupKey:    input.DedupKey,
		TZOffsetMin: input.TZOffsetMin,
		IsTest:      input.IsTest,
		Properties:  input.Properties,
		CreatedAt:   time.Now().UTC(),
	})
	return nil
}

func (m *mockAnalyticsRepo) GetAnalyticsSummary(_ context.Context, _ model.AnalyticsQueryOptions) (*model.AnalyticsSummary, error) {
	actRate := 40.0
	cycleRate := 20.0
	return &model.AnalyticsSummary{
		FormulaVersion:   model.AnalyticsFormulaVersionV2,
		FormulaCutoverAt: model.AnalyticsFormulaCutoverV2,
		Funnel: model.FunnelStats{
			TotalVisitors:            40,
			PlayerOpened:             35,
			WordSelected:             16,
			WordSaved:                4,
			Signups:                  10,
			ActivationRate:           &actRate,
			RegisteredActivationRate: &actRate,
			FirstFullCycleRate:       &cycleRate,
		},
		Cohort: model.CohortMetrics{
			RegisteredUsers:   10,
			GuestOnlyVisitors: 30,
			Activation24h:     model.NewMetricRate(4, 10),
			FirstFullCycle7d:  model.NewMetricRate(2, 10),
			RetentionD1:       model.NewMetricRate(2, 10),
			RetentionD7:       model.NewMetricRate(0, 0),
			RetentionD30:      model.NewMetricRate(0, 0),
		},
		RecentEvents: m.events,
	}, nil
}

func setupTestAnalyticsHandler() (*AnalyticsHandler, *mockAnalyticsRepo) {
	gin.SetMode(gin.TestMode)
	repo := newMockAnalyticsRepo()
	logger := zap.NewNop()
	handler := NewAnalyticsHandler(repo, logger)
	return handler, repo
}

func setupTestJWTService() *service.JWTService {
	cfg := config.JWTConfig{
		SecretKey:  "very-long-test-secret-key-that-is-at-least-32-bytes-long",
		Expiration: time.Hour,
	}
	return service.NewJWTService(&cfg)
}

func TestRecordEvent_WhitelistedEvents(t *testing.T) {
	handler, repo := setupTestAnalyticsHandler()
	events := []string{"open_player", "select_word", "save_word", "review_word", "signup", "return_d2", "onboarding_hint_shown", "onboarding_hint_dismissed"}

	for _, evt := range events {
		w := httptest.NewRecorder()
		c, _ := gin.CreateTestContext(w)

		payload := map[string]interface{}{
			"event":       evt,
			"anonymousId": "anon_test123",
			"properties": map[string]interface{}{
				"source": "youtube",
			},
		}
		body, _ := json.Marshal(payload)
		c.Request, _ = http.NewRequestWithContext(context.Background(), http.MethodPost, "/auth/events", bytes.NewBuffer(body))
		c.Request.Header.Set("Content-Type", "application/json")

		handler.RecordEvent(c)

		if w.Code != http.StatusOK {
			t.Errorf("expected 200 for whitelisted event %s, got %d: %s", evt, w.Code, w.Body.String())
		}
	}

	if len(repo.events) != len(events) {
		t.Fatalf("expected %d events recorded, got %d", len(events), len(repo.events))
	}
}

func TestRecordEvent_UnwhitelistedEvent(t *testing.T) {
	handler, repo := setupTestAnalyticsHandler()

	unwhitelisted := []string{"unknown_event", "identify", "custom_hack", "random"}

	for _, evt := range unwhitelisted {
		w := httptest.NewRecorder()
		c, _ := gin.CreateTestContext(w)

		payload := map[string]interface{}{
			"event": evt,
		}
		body, _ := json.Marshal(payload)
		c.Request, _ = http.NewRequestWithContext(context.Background(), http.MethodPost, "/auth/events", bytes.NewBuffer(body))
		c.Request.Header.Set("Content-Type", "application/json")

		handler.RecordEvent(c)

		if w.Code != http.StatusBadRequest {
			t.Errorf("expected 400 for unwhitelisted event %s, got %d", evt, w.Code)
		}
	}

	if len(repo.events) != 0 {
		t.Fatalf("expected 0 events recorded, got %d", len(repo.events))
	}
}

func TestRecordEvent_EmptyEventName(t *testing.T) {
	handler, _ := setupTestAnalyticsHandler()

	w := httptest.NewRecorder()
	c, _ := gin.CreateTestContext(w)

	payload := map[string]interface{}{
		"event": "   ",
	}
	body, _ := json.Marshal(payload)
	c.Request, _ = http.NewRequest(http.MethodPost, "/auth/events", bytes.NewBuffer(body))
	c.Request.Header.Set("Content-Type", "application/json")

	handler.RecordEvent(c)

	if w.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 for empty event name, got %d", w.Code)
	}
}

func TestRecordEvent_ZeroTrustIdentityAndSanitization(t *testing.T) {
	handler, repo := setupTestAnalyticsHandler()

	// 1. Unauthenticated guest attempting to spoof userId and send personal text
	{
		w := httptest.NewRecorder()
		c, _ := gin.CreateTestContext(w)

		payload := map[string]interface{}{
			"event":       "select_word",
			"userId":      "spoofed-guest-uuid",
			"anonymousId": "anon_guest_1",
			"properties": map[string]interface{}{
				"text":         "my private diary note",
				"sentence":     "secret sentence",
				"translation":  "секретный перевод",
				"email":        "private@user.com",
				"resourceName": "my-private-book.epub",
				"videoTitle":   "Private Video",
				"videoUrl":     "https://private.example/video",
				"isSingleWord": true,
				"source":       "video",
				"format":       "youtube",
			},
		}
		body, _ := json.Marshal(payload)
		c.Request, _ = http.NewRequestWithContext(context.Background(), http.MethodPost, "/auth/events", bytes.NewBuffer(body))
		c.Request.Header.Set("Content-Type", "application/json")

		handler.RecordEvent(c)

		if w.Code != http.StatusOK {
			t.Fatalf("expected 200, got %d", w.Code)
		}
		if len(repo.events) != 1 {
			t.Fatalf("expected 1 event, got %d", len(repo.events))
		}
		ev := repo.events[0]
		if ev.UserID != nil {
			t.Errorf("expected nil userId for unauthenticated request even when payload had userId, got %v", *ev.UserID)
		}
		for _, forbidden := range []string{"text", "sentence", "translation", "email", "resourceName", "videoTitle", "videoUrl"} {
			if _, exists := ev.Properties[forbidden]; exists {
				t.Errorf("expected personal/PII property %q to be stripped", forbidden)
			}
		}
		if ev.Properties["source"] != "video" || ev.Properties["format"] != "youtube" {
			t.Errorf("expected safe metadata to be preserved, got %+v", ev.Properties)
		}
	}

	// 2. Authenticated user via OptionalAuthMiddleware: userId comes from verified JWT, dedup works
	{
		jwtService := setupTestJWTService()
		user := model.NewUser("learner@substreamedu.app")
		token, err := jwtService.GenerateToken(user)
		if err != nil {
			t.Fatalf("generate token: %v", err)
		}

		engine := gin.New()
		engine.POST("/auth/events", middleware.OptionalAuthMiddleware(jwtService), handler.RecordEvent)

		payload := map[string]interface{}{
			"event":             "review_word",
			"anonymousId":       "anon_guest_1",
			"userId":            "wrong-spoofed-id",
			"timezoneOffsetMin": 120,
			"properties": map[string]interface{}{
				"status":   "success",
				"reviewId": "rev-uuid-1",
				"rating":   3,
			},
		}
		body, _ := json.Marshal(payload)

		for i := 0; i < 2; i++ {
			w := httptest.NewRecorder()
			req, _ := http.NewRequestWithContext(context.Background(), http.MethodPost, "/auth/events", bytes.NewBuffer(body))
			req.Header.Set("Content-Type", "application/json")
			req.Header.Set("Authorization", "Bearer "+token)
			engine.ServeHTTP(w, req)

			if w.Code != http.StatusOK {
				t.Fatalf("attempt %d: expected 200, got %d", i+1, w.Code)
			}
		}

		// Second identical review_word must be deduplicated
		if len(repo.events) != 2 {
			t.Fatalf("expected 2 total events after duplicate review_word, got %d", len(repo.events))
		}
		ev := repo.events[1]
		if ev.UserID == nil || *ev.UserID != user.ID.String() {
			t.Errorf("expected verified JWT userId %s, got %v", user.ID.String(), ev.UserID)
		}
		if ev.TZOffsetMin != 120 {
			t.Errorf("expected tzOffsetMin 120, got %d", ev.TZOffsetMin)
		}
		if ev.DedupKey == nil || !strings.HasPrefix(*ev.DedupKey, "review:"+user.ID.String()+":rev-uuid-1:success") {
			t.Errorf("unexpected dedupKey: %v", ev.DedupKey)
		}
	}
}

func TestRecordEvent_BodySizeLimit(t *testing.T) {
	handler, _ := setupTestAnalyticsHandler()

	engine := gin.New()
	engine.POST("/auth/events", middleware.MaxBodySize(4096), handler.RecordEvent)

	largeString := strings.Repeat("A", 5000)
	payload := map[string]interface{}{
		"event": "select_word",
		"properties": map[string]interface{}{
			"large_data": largeString,
		},
	}
	body, _ := json.Marshal(payload)

	w := httptest.NewRecorder()
	req, _ := http.NewRequest(http.MethodPost, "/auth/events", bytes.NewBuffer(body))
	req.Header.Set("Content-Type", "application/json")
	engine.ServeHTTP(w, req)

	if w.Code != http.StatusRequestEntityTooLarge {
		t.Fatalf("expected 413 Payload Too Large for 5KB body, got %d: %s", w.Code, w.Body.String())
	}
}

func TestRecordEvent_RateLimiting(t *testing.T) {
	handler, _ := setupTestAnalyticsHandler()
	limiter := middleware.NewRateLimiter(3, time.Minute)

	engine := gin.New()
	engine.POST("/auth/events", middleware.RateLimit(limiter), handler.RecordEvent)

	payload := []byte(`{"event":"open_player"}`)

	for i := 1; i <= 3; i++ {
		w := httptest.NewRecorder()
		req, _ := http.NewRequest(http.MethodPost, "/auth/events", bytes.NewBuffer(payload))
		req.Header.Set("Content-Type", "application/json")
		req.RemoteAddr = "192.168.1.10:12345"
		engine.ServeHTTP(w, req)

		if w.Code != http.StatusOK {
			t.Fatalf("request %d expected 200, got %d", i, w.Code)
		}
	}

	w := httptest.NewRecorder()
	req, _ := http.NewRequest(http.MethodPost, "/auth/events", bytes.NewBuffer(payload))
	req.Header.Set("Content-Type", "application/json")
	req.RemoteAddr = "192.168.1.10:12345"
	engine.ServeHTTP(w, req)

	if w.Code != http.StatusTooManyRequests {
		t.Fatalf("4th request expected 429 Too Many Requests, got %d", w.Code)
	}

	wDiff := httptest.NewRecorder()
	reqDiff, _ := http.NewRequest(http.MethodPost, "/auth/events", bytes.NewBuffer(payload))
	reqDiff.Header.Set("Content-Type", "application/json")
	reqDiff.RemoteAddr = "192.168.1.20:12345"
	engine.ServeHTTP(wDiff, reqDiff)

	if wDiff.Code != http.StatusOK {
		t.Fatalf("request from different IP expected 200, got %d", wDiff.Code)
	}
}

func TestGetAnalytics_AccessControl(t *testing.T) {
	handler, _ := setupTestAnalyticsHandler()
	jwtService := setupTestJWTService()

	engine := gin.New()
	adminGroup := engine.Group("/admin")
	adminGroup.Use(middleware.AuthMiddleware(jwtService))
	adminGroup.Use(middleware.AdminMiddleware())
	adminGroup.GET("/analytics", handler.GetAnalytics)

	// Case 1: Unauthenticated request -> 401
	{
		w := httptest.NewRecorder()
		req, _ := http.NewRequest(http.MethodGet, "/admin/analytics", nil)
		engine.ServeHTTP(w, req)

		if w.Code != http.StatusUnauthorized {
			t.Fatalf("expected 401 for unauthenticated request, got %d", w.Code)
		}
	}

	// Case 2: Regular user token -> 403
	{
		user := model.NewUser("user@substreamedu.app")
		user.Role = model.RoleUser
		userToken, err := jwtService.GenerateToken(user)
		if err != nil {
			t.Fatalf("failed to generate user token: %v", err)
		}

		w := httptest.NewRecorder()
		req, _ := http.NewRequest(http.MethodGet, "/admin/analytics", nil)
		req.Header.Set("Authorization", "Bearer "+userToken)
		engine.ServeHTTP(w, req)

		if w.Code != http.StatusForbidden {
			t.Fatalf("expected 403 for regular user token, got %d: %s", w.Code, w.Body.String())
		}
	}

	// Case 3: Admin token -> 200 with v2 cohort summary
	{
		admin := model.NewUser("admin@substreamedu.app")
		admin.Role = model.RoleAdmin
		adminToken, err := jwtService.GenerateToken(admin)
		if err != nil {
			t.Fatalf("failed to generate admin token: %v", err)
		}

		w := httptest.NewRecorder()
		req, _ := http.NewRequest(http.MethodGet, "/admin/analytics", nil)
		req.Header.Set("Authorization", "Bearer "+adminToken)
		engine.ServeHTTP(w, req)

		if w.Code != http.StatusOK {
			t.Fatalf("expected 200 for admin token, got %d: %s", w.Code, w.Body.String())
		}

		var resp map[string]interface{}
		if err := json.Unmarshal(w.Body.Bytes(), &resp); err != nil {
			t.Fatalf("failed to decode response: %v", err)
		}

		data := resp["data"].(map[string]interface{})
		if data["formulaVersion"] != model.AnalyticsFormulaVersionV2 {
			t.Errorf("expected formulaVersion %s, got %v", model.AnalyticsFormulaVersionV2, data["formulaVersion"])
		}
		funnel := data["funnel"].(map[string]interface{})
		if funnel["registeredActivationRate"] != 40.0 {
			t.Errorf("expected registeredActivationRate 40.0, got %v", funnel["registeredActivationRate"])
		}
		cohort := data["cohort"].(map[string]interface{})
		retD7 := cohort["retentionD7"].(map[string]interface{})
		if retD7["rate"] != nil {
			t.Errorf("expected nil rate for zero denominator retentionD7, got %v", retD7["rate"])
		}
	}
}

func TestRecordEvent_FirstLesson(t *testing.T) {
	for _, tc := range []struct {
		format, status string
		want           int
	}{
		{"promo", "exposure", 200}, {"phrase", "translation", 200}, {"phrase", "visit", 200},
		{"", "", 400}, {"video", "visit", 400}, {"promo", "unknown", 400},
	} {
		h, repo := setupTestAnalyticsHandler()
		w := httptest.NewRecorder()
		c, _ := gin.CreateTestContext(w)
		body, _ := json.Marshal(RecordEventRequest{
			Event: "first_lesson", AnonymousID: "anon_test",
			Properties: map[string]interface{}{"format": tc.format, "status": tc.status},
		})
		c.Request, _ = http.NewRequestWithContext(context.Background(), http.MethodPost, "/auth/events", bytes.NewReader(body))
		h.RecordEvent(c)
		if w.Code != tc.want || (tc.want == 400 && len(repo.events) != 0) {
			t.Errorf("%s/%s: got %d, want %d, recorded %d", tc.format, tc.status, w.Code, tc.want, len(repo.events))
		}
	}
}

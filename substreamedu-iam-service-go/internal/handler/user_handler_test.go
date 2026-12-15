package handler

import (
	"bytes"
	"encoding/base64"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/substreamedu/substreamedu-iam-service/internal/dto"
	"github.com/substreamedu/substreamedu-iam-service/internal/model"
	"github.com/substreamedu/substreamedu-iam-service/internal/service"
	"go.uber.org/zap"
)

// Minimal valid 1x1 transparent PNG bytes.
var validPNGBase64 = base64.StdEncoding.EncodeToString([]byte{
	0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A,
	0x00, 0x00, 0x00, 0x0D, 0x49, 0x48, 0x44, 0x52,
	0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
	0x08, 0x06, 0x00, 0x00, 0x00, 0x1F, 0x15, 0xC4,
	0x89, 0x00, 0x00, 0x00, 0x0A, 0x49, 0x44, 0x41,
	0x54, 0x78, 0x9C, 0x63, 0x00, 0x01, 0x00, 0x00,
	0x05, 0x00, 0x01, 0x0D, 0x0A, 0x2D, 0xB4, 0x00,
	0x00, 0x00, 0x00, 0x49, 0x45, 0x4E, 0x44, 0xAE,
	0x42, 0x60, 0x82,
})

func setupUserHandlerTest(t *testing.T, authUserID string) (*gin.Engine, *mockUserRepo, *model.User) {
	t.Helper()
	gin.SetMode(gin.TestMode)

	repo := newMockUserRepo()
	user := model.NewUser("learner@example.com")
	user.IsPremium = true
	user.TranslationCount = 42
	user.SavedWordsCount = 15
	repo.users[user.ID] = user

	logger := zap.NewNop()
	userSvc := service.NewUserService(repo, logger)
	userHandler := NewUserHandler(userSvc, logger)

	engine := gin.New()
	engine.PATCH("/auth-service/users/me/profile", func(c *gin.Context) {
		if authUserID != "" {
			c.Set("userID", authUserID)
		}
		userHandler.UpdateProfile(c)
	})

	return engine, repo, user
}

func TestUpdateProfile_SuccessAndPartialUpdates(t *testing.T) {
	repo := newMockUserRepo()
	user := model.NewUser("learner@example.com")
	user.IsPremium = true
	user.TranslationCount = 42
	repo.users[user.ID] = user

	logger := zap.NewNop()
	userSvc := service.NewUserService(repo, logger)
	userHandler := NewUserHandler(userSvc, logger)

	gin.SetMode(gin.TestMode)
	engine := gin.New()
	engine.PATCH("/auth-service/users/me/profile", func(c *gin.Context) {
		c.Set("userID", user.ID.String())
		userHandler.UpdateProfile(c)
	})

	pngDataURL := "data:image/png;base64," + validPNGBase64

	// 1. Set both displayName and avatarUrl
	body, _ := json.Marshal(map[string]string{
		"displayName": "  Viktor Piven  ",
		"avatarUrl":   pngDataURL,
	})
	req := httptest.NewRequestWithContext(t.Context(), http.MethodPatch, "/auth-service/users/me/profile", bytes.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()
	engine.ServeHTTP(w, req)

	if w.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d: %s", w.Code, w.Body.String())
	}

	var resp dto.ApiResponse[dto.UserDTO]
	if err := json.Unmarshal(w.Body.Bytes(), &resp); err != nil {
		t.Fatalf("unmarshal response: %v", err)
	}
	if resp.Data.DisplayName == nil || *resp.Data.DisplayName != "Viktor Piven" {
		t.Fatalf("expected trimmed displayName 'Viktor Piven', got %v", resp.Data.DisplayName)
	}
	if resp.Data.AvatarURL == nil || *resp.Data.AvatarURL != pngDataURL {
		t.Fatalf("expected avatarUrl to match uploaded PNG")
	}
	if !resp.Data.IsPremium || resp.Data.TranslationCount != 42 {
		t.Fatalf("expected existing quota/premium fields untouched")
	}

	// 2. Partial update: only displayName -> avatarUrl must remain intact
	body2, _ := json.Marshal(map[string]string{
		"displayName": "Viktor",
	})
	req2 := httptest.NewRequestWithContext(t.Context(), http.MethodPatch, "/auth-service/users/me/profile", bytes.NewReader(body2))
	req2.Header.Set("Content-Type", "application/json")
	w2 := httptest.NewRecorder()
	engine.ServeHTTP(w2, req2)

	if w2.Code != http.StatusOK {
		t.Fatalf("expected 200 on partial update, got %d: %s", w2.Code, w2.Body.String())
	}
	var resp2 dto.ApiResponse[dto.UserDTO]
	_ = json.Unmarshal(w2.Body.Bytes(), &resp2)
	if resp2.Data.DisplayName == nil || *resp2.Data.DisplayName != "Viktor" {
		t.Fatalf("expected displayName 'Viktor', got %v", resp2.Data.DisplayName)
	}
	if resp2.Data.AvatarURL == nil || *resp2.Data.AvatarURL != pngDataURL {
		t.Fatalf("expected avatarUrl preserved on partial update")
	}

	// 3. Clear avatarUrl with empty string -> becomes nil while displayName stays
	body3, _ := json.Marshal(map[string]string{
		"avatarUrl": "",
	})
	req3 := httptest.NewRequestWithContext(t.Context(), http.MethodPatch, "/auth-service/users/me/profile", bytes.NewReader(body3))
	req3.Header.Set("Content-Type", "application/json")
	w3 := httptest.NewRecorder()
	engine.ServeHTTP(w3, req3)

	if w3.Code != http.StatusOK {
		t.Fatalf("expected 200 on avatar clear, got %d: %s", w3.Code, w3.Body.String())
	}
	var resp3 dto.ApiResponse[dto.UserDTO]
	_ = json.Unmarshal(w3.Body.Bytes(), &resp3)
	if resp3.Data.AvatarURL != nil {
		t.Fatalf("expected avatarUrl cleared to nil, got %v", *resp3.Data.AvatarURL)
	}
	if resp3.Data.DisplayName == nil || *resp3.Data.DisplayName != "Viktor" {
		t.Fatalf("expected displayName preserved on avatar clear")
	}
}

func TestUpdateProfile_UnauthorizedWithoutJWTContext(t *testing.T) {
	engine, _, _ := setupUserHandlerTest(t, "")

	body := []byte(`{"displayName":"Test"}`)
	req := httptest.NewRequestWithContext(t.Context(), http.MethodPatch, "/auth-service/users/me/profile", bytes.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()
	engine.ServeHTTP(w, req)

	if w.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 when userID missing from JWT context, got %d", w.Code)
	}
}

func TestUpdateProfile_ValidationRejections(t *testing.T) {
	repo := newMockUserRepo()
	user := model.NewUser("learner@example.com")
	repo.users[user.ID] = user
	userSvc := service.NewUserService(repo, zap.NewNop())
	userHandler := NewUserHandler(userSvc, zap.NewNop())

	gin.SetMode(gin.TestMode)
	engine := gin.New()
	engine.PATCH("/auth-service/users/me/profile", func(c *gin.Context) {
		c.Set("userID", user.ID.String())
		userHandler.UpdateProfile(c)
	})

	svgPayload := "data:image/svg+xml;base64," + base64.StdEncoding.EncodeToString([]byte("<svg onload=alert(1)></svg>"))
	spoofedPNG := "data:image/png;base64," + base64.StdEncoding.EncodeToString([]byte("<html><script>alert(1)</script></html>"))
	oversized := "data:image/png;base64," + strings.Repeat("A", 210*1024)

	cases := []struct {
		payload map[string]any
		name    string
	}{
		{name: "empty payload", payload: map[string]any{}},
		{name: "name too long", payload: map[string]any{"displayName": strings.Repeat("a", 81)}},
		{name: "name with control char", payload: map[string]any{"displayName": "Bad\nName"}},
		{name: "svg data url rejected", payload: map[string]any{"avatarUrl": svgPayload}},
		{name: "spoofed png mime rejected", payload: map[string]any{"avatarUrl": spoofedPNG}},
		{name: "javascript scheme rejected", payload: map[string]any{"avatarUrl": "javascript:alert(1)"}},
		{name: "http scheme rejected", payload: map[string]any{"avatarUrl": "http://example.com/a.png"}},
		{name: "oversized data url rejected", payload: map[string]any{"avatarUrl": oversized}},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			b, _ := json.Marshal(tc.payload)
			req := httptest.NewRequestWithContext(t.Context(), http.MethodPatch, "/auth-service/users/me/profile", bytes.NewReader(b))
			req.Header.Set("Content-Type", "application/json")
			w := httptest.NewRecorder()
			engine.ServeHTTP(w, req)

			if w.Code != http.StatusBadRequest {
				t.Errorf("%s: expected 400, got %d: %s", tc.name, w.Code, w.Body.String())
			}
		})
	}
}

func TestUpdateProfile_ValidHTTPSAvatarAndNotFound(t *testing.T) {
	repo := newMockUserRepo()
	user := model.NewUser("learner@example.com")
	repo.users[user.ID] = user
	userSvc := service.NewUserService(repo, zap.NewNop())
	userHandler := NewUserHandler(userSvc, zap.NewNop())

	gin.SetMode(gin.TestMode)
	engine := gin.New()
	engine.PATCH("/auth-service/users/me/profile", func(c *gin.Context) {
		c.Set("userID", user.ID.String())
		userHandler.UpdateProfile(c)
	})

	body := []byte(`{"avatarUrl":"https://lh3.googleusercontent.com/a/avatar123"}`)
	req := httptest.NewRequestWithContext(t.Context(), http.MethodPatch, "/auth-service/users/me/profile", bytes.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()
	engine.ServeHTTP(w, req)
	if w.Code != http.StatusOK {
		t.Fatalf("expected 200 for valid https avatar, got %d: %s", w.Code, w.Body.String())
	}

	// Non-existent user
	engine404 := gin.New()
	engine404.PATCH("/auth-service/users/me/profile", func(c *gin.Context) {
		c.Set("userID", uuid.New().String())
		userHandler.UpdateProfile(c)
	})
	req404 := httptest.NewRequestWithContext(t.Context(), http.MethodPatch, "/auth-service/users/me/profile", bytes.NewReader([]byte(`{"displayName":"Ghost"}`)))
	req404.Header.Set("Content-Type", "application/json")
	w404 := httptest.NewRecorder()
	engine404.ServeHTTP(w404, req404)
	if w404.Code != http.StatusNotFound {
		t.Fatalf("expected 404 for unknown user, got %d", w404.Code)
	}
}

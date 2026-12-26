package handler

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/google/uuid"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/client"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/model"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/repository"
	"go.uber.org/zap"
)

type fakeAssignments struct {
	repository.AssignmentRepository
	items []model.AssignmentItem
}

func (f *fakeAssignments) ListGroupAssignments(context.Context, uuid.UUID, uuid.UUID) ([]model.AssignmentItem, error) {
	return f.items, nil
}

func listAttempts(t *testing.T, iam http.HandlerFunc, items []model.AssignmentItem) []model.AssignmentItem {
	t.Helper()
	server := httptest.NewServer(iam)
	defer server.Close()
	h := NewGroupHandler(nil, &fakeAssignments{items: items}).WithIAMClient(client.NewIAMClient(server.URL, "key", zap.NewNop()))
	r := setupGroupTestRouter(h, uuid.NewString(), "teacher@example.com")
	r.GET("/groups/:groupId/assignments", h.ListGroupAssignments)
	w := httptest.NewRecorder()
	r.ServeHTTP(w, httptest.NewRequestWithContext(t.Context(), http.MethodGet, "/groups/"+uuid.NewString()+"/assignments", nil))
	var body struct {
		Data []model.AssignmentItem `json:"data"`
	}
	if w.Code != http.StatusOK {
		t.Fatalf("status %d: %s", w.Code, w.Body)
	}
	if err := json.Unmarshal(w.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	return body.Data
}

func TestListGroupAssignments_NamesStudents(t *testing.T) {
	// More students than IAM takes in one request, each with two assignments.
	attempts := make([]model.AssignmentAttemptSummary, 150)
	for i := range attempts {
		attempts[i] = model.AssignmentAttemptSummary{UserID: uuid.New(), Email: "student@example.com"}
	}
	unknown := attempts[149].UserID
	asked := 0
	iam := func(w http.ResponseWriter, r *http.Request) {
		var req struct {
			UserIDs []uuid.UUID `json:"userIds"`
		}
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil || len(req.UserIDs) > 100 {
			w.WriteHeader(http.StatusBadRequest)
			return
		}
		asked += len(req.UserIDs)
		profiles := make([]client.UserProfileInfo, 0, len(req.UserIDs))
		for _, id := range req.UserIDs {
			if id != unknown {
				profiles = append(profiles, client.UserProfileInfo{UserID: id, DisplayName: "Name " + id.String()})
			}
		}
		_ = json.NewEncoder(w).Encode(map[string]any{"success": true, "data": profiles})
	}
	second := append([]model.AssignmentAttemptSummary(nil), attempts...)
	items := listAttempts(t, iam, []model.AssignmentItem{{Attempts: attempts}, {Attempts: second}})

	if asked != 150 {
		t.Fatalf("expected every student to be asked for once, got %d", asked)
	}
	for _, item := range items {
		for _, a := range item.Attempts {
			want := "Name " + a.UserID.String()
			if a.UserID == unknown {
				want = ""
			}
			if a.DisplayName != want || a.Email == "" {
				t.Fatalf("expected %q, got %q (%s)", want, a.DisplayName, a.Email)
			}
		}
	}
}

func TestListGroupAssignments_WorksWithoutIAM(t *testing.T) {
	iam := func(w http.ResponseWriter, _ *http.Request) { w.WriteHeader(http.StatusBadRequest) }
	items := listAttempts(t, iam, []model.AssignmentItem{{Attempts: []model.AssignmentAttemptSummary{{UserID: uuid.New(), Email: "student@example.com"}}}})
	if got := items[0].Attempts[0]; got.DisplayName != "" || got.Email != "student@example.com" {
		t.Fatalf("unexpected attempt: %+v", got)
	}
}

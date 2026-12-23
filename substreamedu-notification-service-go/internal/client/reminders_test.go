package client

import (
	"context"
	"fmt"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/google/uuid"
)

func TestReminderSources(t *testing.T) {
	user := uuid.New()
	api := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("X-User-Id") != user.String() || r.Header.Get("X-Internal-Service-Key") != "test" {
			t.Error("wrong identity")
		}
		switch r.URL.Path {
		case "/dictionary/srs/today":
			if r.Header.Get("X-Timezone") != "Asia/Kathmandu" {
				t.Error("wrong timezone")
			}
			fmt.Fprint(w, `{"status":"success","data":{"cards":[{"id":21,"resourceName":"Book"}]}}`)
		case "/dictionary/me/assignments":
			fmt.Fprint(w, `{"status":"success","data":[{"id":"assignment","groupName":"Class","shareToken":"token","dueAt":"2026-10-01T00:00:00Z"}]}`)
		default:
			t.Error(r.URL.Path)
		}
	}))
	defer api.Close()
	c := DictionaryClient{baseURL: api.URL, httpClient: api.Client(), internalServiceKey: "test"}
	cards, err := c.CardsInZone(context.Background(), user, "Asia/Kathmandu")
	if err != nil || len(cards) != 1 || cards[0].ResourceName != "Book" {
		t.Fatal(cards, err)
	}
	tasks, err := c.PendingHomework(context.Background(), user)
	if err != nil || len(tasks) != 1 || tasks[0].Due == nil || tasks[0].ShareToken != "token" {
		t.Fatal(tasks, err)
	}
}

func TestReminderQueueRequiresExplicitArray(t *testing.T) {
	for _, tc := range []struct {
		body string
		bad  bool
	}{
		{`{"status":"success","data":{}}`, true},
		{`{"status":"success","data":{"cards":null}}`, true},
		{`{"status":"success","data":{"cards":[]}}`, false},
	} {
		api := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { fmt.Fprint(w, tc.body) }))
		c := DictionaryClient{baseURL: api.URL, httpClient: api.Client()}
		_, err := c.CardsInZone(context.Background(), uuid.New(), "UTC")
		api.Close()
		if (err != nil) != tc.bad {
			t.Fatal(tc.body, err)
		}
	}
}

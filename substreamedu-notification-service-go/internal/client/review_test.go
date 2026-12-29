package client

import (
	"fmt"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/google/uuid"
)

func TestReviewReceipt(t *testing.T) {
	const raw = `{"card":{"id":42},"learningDue":"2026-12-29T11:10:00Z","repeatInSession":true}`
	for _, body := range []string{raw, `{"status":"success","data":` + raw + `}`} {
		api := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
			fmt.Fprint(w, body)
		}))
		c := DictionaryClient{baseURL: api.URL, httpClient: api.Client(), internalServiceKey: "test"}
		receipt, err := c.ReviewCard(t.Context(), uuid.New(), 42, "forgot", 3500)
		api.Close()
		if err != nil || receipt.LearningDue == nil || receipt.Card.ID != 42 {
			t.Fatal(receipt, err)
		}
	}
}

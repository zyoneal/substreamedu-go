package service

import (
	"github.com/stretchr/testify/require"
	"go.uber.org/zap"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestPixabayRanksRelevantCandidate(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		q := r.URL.Query()
		if q.Get("q") != "river bank" || q.Get("safesearch") != "true" || q.Get("per_page") != "12" || q.Get("image_type") != "photo" {
			t.Error("incorrect search settings")
		}
		w.Write([]byte(`{"hits":[{"tags":"bank, money, finance","webformatURL":"https://pixabay.com/bad.jpg"},{"tags":"river, bank, landscape","webformatURL":"https://pixabay.com/shore.jpg","webformatWidth":540,"webformatHeight":500}]}`))
	}))
	defer server.Close()
	s := NewNounProjectService("", "", "key", zap.NewNop())
	s.pixabayBaseURL = server.URL
	s.iconifyBaseURL = server.URL
	got, err := s.GetIcon(t.Context(), "river bank")
	require.NoError(t, err)
	require.Equal(t, "https://pixabay.com/shore.jpg", got)
}

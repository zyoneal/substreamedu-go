package service

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/redis/go-redis/v9"
	"github.com/stretchr/testify/require"
	"go.uber.org/zap"
)

type pictureCacheStub struct {
	t      *testing.T
	values sync.Map
}

func (c *pictureCacheStub) Get(_ context.Context, key string) *redis.StringCmd {
	if v, ok := c.values.Load(key); ok {
		return redis.NewStringResult(string(v.([]byte)), nil)
	}
	return redis.NewStringResult("", redis.Nil)
}

func (c *pictureCacheStub) Set(_ context.Context, key string, v any, ttl time.Duration) *redis.StatusCmd {
	if ttl != 24*time.Hour {
		c.t.Errorf("unexpected picture cache lifetime %v", ttl)
	}
	c.values.Store(key, v)
	return redis.NewStatusResult("OK", nil)
}

func TestVisualSenseImages(t *testing.T) {
	var calls atomic.Int32
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		calls.Add(1)
		var hits []pictureHit
		switch r.URL.Query().Get("q") {
		case "river shore":
			hits = []pictureHit{
				{Tags: "river shore, collage", URL: "https://pixabay.com/noise.jpg"},
				{Tags: "river shore, city", URL: "https://pixabay.com/city.jpg"},
			}
		case "river":
			hits = []pictureHit{
				{Tags: "river", URL: "https://other.invalid/unknown.jpg"},
				{Tags: "river", URL: "https://pixabay.com/wide.jpg", Width: 800, Height: 200},
				{Tags: "river", URL: "https://cdn.pixabay.com/river.jpg"},
			}
		case "bank building":
			hits = []pictureHit{
				{Tags: "bank building, river", URL: "https://pixabay.com/wrong.jpg"},
				{Tags: "bank, building", URL: "https://pixabay.com/bank.jpg"},
			}
		default:
			t.Error("a rejected sense triggered a search")
		}
		if err := json.NewEncoder(w).Encode(map[string]any{"hits": hits}); err != nil {
			t.Error(err)
		}
	}))
	defer server.Close()
	s := NewNounProjectService("", "", "key", zap.NewNop()).WithCache(&pictureCacheStub{t: t})
	s.pixabayBaseURL, s.iconifyBaseURL = server.URL, server.URL
	const raw = `{"translation":"берег","definition":"Land along a river.","imageUrl":"fake",
		"visual":{"query":"River shore","fallback_query":"river","type":"photo","confidence":0.99,"required_concepts":["river"],"exclude":["city"]},
		"senses":["malformed",{"text":"  БЕРЕГ ","definition":"duplicate"},{"text":"нет"},
			{"text":"банк","definition":"A place to keep money.","visual":{"query":"bank building","type":"photo","confidence":0.94,"exclude":["river"]}},
			{"text":"крен","definition":"A tilt to one side.","imageUrl":"fake","visual":null},
			{"text":"extra","definition":"over limit","visual":{"query":"extra"}}]}`
	for range 2 {
		d, err := s.DecodeTranslation(t.Context(), raw)
		require.NoError(t, err)
		require.Equal(t, "https://cdn.pixabay.com/river.jpg", d.ImageUrl)
		require.Equal(t, "river shore", d.VisualKeyword)
		require.Equal(t, []string{"банк", "крен"}, d.OtherMeanings)
		require.Len(t, d.Senses, 2)
		require.Equal(t, "A place to keep money.", d.Senses[0].Definition)
		require.Equal(t, "https://pixabay.com/bank.jpg", d.Senses[0].ImageURL)
		require.Empty(t, d.Senses[1].ImageURL)
	}
	require.EqualValues(t, 3, calls.Load(), "cache both hits and misses")
}

func TestVisualOmitUnreliablePlans(t *testing.T) {
	for _, raw := range []string{`null`, `"wrong"`, `{"query":"hair","type":"invalid"}`, `{"query":"hair","confidence":0.1}`, `{"query":"a query with too many words"}`, `{"query":"https://example.org"}`} {
		require.Empty(t, parsePlan(json.RawMessage(raw), "hair").Query, raw)
	}
	plan := visualPlan{Query: "single hair strand macro", Required: []string{"strand", "hair"}}
	require.Zero(t, pictureScore(pictureHit{Tags: "hair, macro, hairstyle"}, plan.Query, plan))
	require.Zero(t, pictureScore(pictureHit{Tags: "hair, strands, texture"}, "hair strand", plan))
	require.Positive(t, pictureScore(pictureHit{Tags: "single hair, strand"}, plan.Query, plan))
	var s *NounProjectService
	d, err := s.DecodeTranslation(t.Context(), `{"translation":"хоча","visual":null,"visual_keyword":"rain","imageUrl":"fake","other_meanings":["хоч"]}`)
	require.NoError(t, err)
	require.Empty(t, d.ImageUrl)
	require.Empty(t, d.VisualKeyword)
	require.Equal(t, []string{"хоч"}, d.OtherMeanings)
}

func TestVisualProviderFailurePreservesDefinitions(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusTooManyRequests)
	}))
	defer server.Close()
	s := NewNounProjectService("", "", "key", zap.NewNop())
	s.pixabayBaseURL, s.iconifyBaseURL = server.URL, server.URL
	d, err := s.DecodeTranslation(t.Context(), `{"translation":"бігти","definition":"Move fast.","visual_keyword":"running","senses":[{"text":"керувати","definition":"Be in charge."}]}`)
	require.NoError(t, err)
	require.Equal(t, "Move fast.", d.Definition)
	require.Empty(t, d.ImageUrl)
	require.Len(t, d.Senses, 1)
	require.Equal(t, "Be in charge.", d.Senses[0].Definition)
}

// This cache deliberately ignores cancellation, as a network read can do.
type delayedPictureCache struct {
	pictureCacheStub
}

func (c *delayedPictureCache) Get(_ context.Context, _ string) *redis.StringCmd {
	time.Sleep(450 * time.Millisecond)
	return redis.NewStringResult(`[{"webformatURL":"https://pixabay.com/late.jpg","tags":"river"}]`, nil)
}

func TestVisualDeadlineIncludesCache(t *testing.T) {
	s := NewNounProjectService("", "", "key", zap.NewNop()).WithCache(&delayedPictureCache{})
	start := time.Now()
	ctx, cancel := context.WithTimeout(t.Context(), 40*time.Millisecond)
	defer cancel()
	got, err := s.DecodeTranslation(ctx, `{"translation":"річка","visual_keyword":"river"}`)
	require.NoError(t, err)
	require.Less(t, time.Since(start), 300*time.Millisecond)
	require.Empty(t, got.ImageUrl)
	require.Equal(t, "річка", got.Translation)
}

func TestVisualIconCannotIgnoreConstraints(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		if err := json.NewEncoder(w).Encode(map[string]any{"icons": []string{"mdi:bank", "mdi:tree"}}); err != nil {
			t.Error(err)
		}
	}))
	defer server.Close()
	s := NewNounProjectService("", "", "", zap.NewNop())
	s.iconifyBaseURL = server.URL
	icon, err := s.resolve(t.Context(), visualPlan{Query: "bank", Required: []string{"river"}, Exclude: []string{"finance"}})
	require.NoError(t, err)
	require.Empty(t, icon)
	icon, err = s.resolve(t.Context(), visualPlan{Query: "tree", Required: []string{"tree"}})
	require.NoError(t, err)
	require.Equal(t, server.URL+"/mdi/tree.svg", icon)
}

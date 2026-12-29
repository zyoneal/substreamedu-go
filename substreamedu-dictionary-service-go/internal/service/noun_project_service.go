package service

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/redis/go-redis/v9"
	"github.com/sony/gobreaker"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/resilience"
	"go.uber.org/zap"
)

type NounProjectService struct {
	pixabayKey                     string
	logger                         *zap.Logger
	pixabayBaseURL, iconifyBaseURL string
	pixabayBreaker, iconifyBreaker *gobreaker.CircuitBreaker
	cache                          visualCache
	client                         *http.Client
}

type visualCache interface {
	Get(context.Context, string) *redis.StringCmd
	Set(context.Context, string, any, time.Duration) *redis.StatusCmd
}

// NewNounProjectService sets up the picture providers and their circuit breakers.
func NewNounProjectService(_, _, pixabayKey string, logger *zap.Logger) *NounProjectService {
	return &NounProjectService{
		pixabayKey:     pixabayKey,
		logger:         logger,
		pixabayBaseURL: "https://pixabay.com/api/",
		iconifyBaseURL: "https://api.iconify.design",
		pixabayBreaker: resilience.NewCircuitBreaker("pixabay-api", logger),
		iconifyBreaker: resilience.NewCircuitBreaker("iconify-api", logger),
		client:         &http.Client{Timeout: 1100 * time.Millisecond},
	}
}

// WithCache attaches a shared cache at startup, before serving requests.
func (s *NounProjectService) WithCache(cache visualCache) *NounProjectService {
	s.cache = cache
	return s
}

// GetIcon accepts a search phrase from legacy callers, never the raw subtitle.
func (s *NounProjectService) GetIcon(ctx context.Context, query string) (string, error) {
	return s.resolve(ctx, parsePlan(nil, query))
}

func (s *NounProjectService) resolve(ctx context.Context, plan visualPlan) (string, error) {
	if plan.Query == "" {
		return "", nil
	}
	if s.pixabayKey != "" {
		for _, query := range []string{plan.Query, plan.Fallback} {
			if query == "" || ctx.Err() != nil {
				break
			}
			hits, err := s.candidates(ctx, query, plan.Type)
			if err != nil {
				s.logger.Debug("Pixabay unavailable")
				break
			}
			if best := bestCandidate(hits, query, plan); best != "" {
				return best, nil
			}
			if plan.Query == plan.Fallback {
				break
			}
		}
	}
	// A generic icon cannot substitute for a specific scene or action.
	if ctx.Err() != nil || strings.Contains(plan.Query, " ") || (plan.Type == "photo" && s.pixabayKey != "") {
		return "", ctx.Err()
	}
	// Iconify supplies only an identifier, so the name itself must be
	// sufficient to disambiguate the meaning.
	if len(plan.Exclude) > 0 || pictureScore(pictureHit{Tags: plan.Query}, plan.Query, plan) == 0 {
		return "", nil
	}
	return s.exactIcon(ctx, plan.Query)
}

func (s *NounProjectService) candidates(ctx context.Context, query, kind string) ([]pictureHit, error) {
	// Cache searches, not the final pick. Two senses can rank the same hits differently.
	key := "pixabay:v1:" + kind + ":" + query
	if s.cache != nil {
		var hits []pictureHit
		if raw, err := s.cache.Get(ctx, key).Bytes(); err == nil && json.Unmarshal(raw, &hits) == nil {
			return hits, nil
		}
	}
	if err := ctx.Err(); err != nil {
		return nil, err
	}
	result, err := s.pixabayBreaker.Execute(func() (any, error) {
		params := url.Values{"key": {s.pixabayKey}, "q": {query}, "image_type": {kind}, "per_page": {"12"}, "safesearch": {"true"}}
		var resp struct {
			Hits []pictureHit `json:"hits"`
		}
		if err := s.fetch(ctx, s.pixabayBaseURL+"?"+params.Encode(), &resp); err != nil {
			return nil, err
		}
		return resp.Hits, nil
	})
	if err != nil {
		return nil, err
	}
	hits, ok := result.([]pictureHit)
	if !ok {
		return nil, fmt.Errorf("invalid picture search response")
	}
	if s.cache != nil {
		if raw, err := json.Marshal(hits); err == nil {
			if err := s.cache.Set(ctx, key, raw, 24*time.Hour).Err(); err != nil {
				s.logger.Debug("Picture search cache write failed")
			}
		}
	}
	return hits, nil
}

func (s *NounProjectService) fetch(ctx context.Context, endpoint string, target any) error {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, endpoint, nil)
	if err != nil {
		return fmt.Errorf("invalid picture search request")
	}
	resp, err := s.client.Do(req)
	if err != nil {
		return fmt.Errorf("picture search unavailable")
	}
	defer func() {
		if err := resp.Body.Close(); err != nil {
			s.logger.Debug("Failed to close picture search response")
		}
	}()
	if resp.StatusCode != http.StatusOK {
		return fmt.Errorf("picture search status %d", resp.StatusCode)
	}
	return json.NewDecoder(io.LimitReader(resp.Body, 1<<20)).Decode(target)
}

func (s *NounProjectService) exactIcon(ctx context.Context, query string) (string, error) {
	result, err := s.iconifyBreaker.Execute(func() (any, error) {
		var response struct {
			Icons []string `json:"icons"`
		}
		if err := s.fetch(ctx, s.iconifyBaseURL+"/search?query="+url.QueryEscape(query)+"&limit=32", &response); err != nil {
			return "", err
		}
		for _, id := range response.Icons {
			prefix, name, ok := strings.Cut(id, ":")
			if ok && name == query && cleanQuery(prefix) == prefix && prefix != "" {
				return s.iconifyBaseURL + "/" + prefix + "/" + name + ".svg", nil
			}
		}
		return "", nil
	})
	if err != nil {
		return "", err
	}
	icon, ok := result.(string)
	if !ok {
		return "", fmt.Errorf("invalid icon search response")
	}
	return icon, nil
}

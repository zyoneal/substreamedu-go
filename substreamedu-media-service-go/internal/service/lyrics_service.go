package service

import (
	"context"
	"crypto/sha256"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"

	"github.com/redis/go-redis/v9"
	"go.uber.org/zap"
)

const (
	lyricsCacheTTL       = 24 * time.Hour
	lrclibTimeout        = 3 * time.Second
	lrclibTotalTimeout   = 8 * time.Second
	lrclibAttempts       = 3
	lrclibMinPause       = 700 * time.Millisecond
	lrclibMaxPause       = 2 * time.Second
	lyricsOvhTimeout     = 1500 * time.Millisecond
	lyricsMaxAnswerBytes = 4 << 20
)

// ErrLyricsUnavailable says that the source did not answer, so it is unknown
// whether the song has lyrics.
var ErrLyricsUnavailable = errors.New("lyrics source is unavailable")

type LyricsResponse struct {
	Lyrics string `json:"lyrics"`
	Source string `json:"source"`
	Artist string `json:"artist"`
	Title  string `json:"title"`
	// Synced holds the lines with their times, one text for every known recording.
	Synced []TimedLyrics `json:"synced,omitempty"`
}

type LyricsService struct {
	client       *http.Client
	redis        *redis.Client
	logger       *zap.Logger
	lrclibURL    string
	lyricsOvhURL string
}

// NewLyricsService creates the service; without Redis nothing is cached.
func NewLyricsService(rdb *redis.Client, logger *zap.Logger) *LyricsService {
	return &LyricsService{
		client: &http.Client{Transport: &http.Transport{
			Proxy:               http.ProxyFromEnvironment,
			MaxIdleConns:        50,
			MaxIdleConnsPerHost: 10,
			IdleConnTimeout:     90 * time.Second,
		}},
		redis:        rdb,
		logger:       logger,
		lrclibURL:    "https://lrclib.net",
		lyricsOvhURL: "https://api.lyrics.ovh",
	}
}

// GetLyrics returns nil without an error when the song has no known lyrics.
// The query is what the visitor searched for, it may be empty.
func (s *LyricsService) GetLyrics(ctx context.Context, artist, title, query string) (*LyricsResponse, error) {
	req := newLyricsRequest(artist, title, query)
	key := req.cacheKey()
	if cached := s.cached(ctx, key); cached != nil {
		return cached, nil
	}

	searching, cancel := context.WithTimeout(ctx, lrclibTotalTimeout)
	defer cancel()
	for _, text := range req.searches() {
		candidates, err := s.searchLrcLib(searching, text)
		if err != nil {
			s.logger.Warn("LRCLIB search failed", zap.String("search", text), zap.Error(err))
			if res := s.tryLyricsOvh(ctx, req); res != nil {
				return res, nil
			}
			return nil, fmt.Errorf("%w: %w", ErrLyricsUnavailable, err)
		}
		if songs := req.matching(candidates); len(songs) > 0 {
			found := songs[0]
			res := &LyricsResponse{Lyrics: found.PlainLyrics, Source: "lrclib", Artist: found.ArtistName, Title: found.TrackName, Synced: timedVersions(songs)}
			s.remember(ctx, key, res)
			return res, nil
		}
	}
	s.logger.Info("No lyrics found", zap.String("artist", artist), zap.String("title", title))
	return nil, nil
}

func (r lyricsRequest) cacheKey() string {
	parts := strings.ToLower(strings.Join([]string{r.artist, r.title, r.query}, "\x00"))
	return fmt.Sprintf("lyrics:v2:%x", sha256.Sum256([]byte(parts)))
}

func (s *LyricsService) cached(ctx context.Context, key string) *LyricsResponse {
	if s.redis == nil {
		return nil
	}
	data, err := s.redis.Get(ctx, key).Bytes()
	if err != nil {
		return nil
	}
	var res LyricsResponse
	if json.Unmarshal(data, &res) != nil || res.Lyrics == "" {
		return nil
	}
	return &res
}

func (s *LyricsService) remember(ctx context.Context, key string, res *LyricsResponse) {
	if s.redis == nil {
		return
	}
	data, err := json.Marshal(res)
	if err == nil {
		err = s.redis.Set(ctx, key, data, lyricsCacheTTL).Err()
	}
	if err != nil {
		s.logger.Warn("Failed to cache lyrics", zap.Error(err))
	}
}

func (s *LyricsService) searchLrcLib(ctx context.Context, text string) ([]lyricsCandidate, error) {
	address := s.lrclibURL + "/api/search?q=" + url.QueryEscape(text)
	for attempt := 1; ; attempt++ {
		var candidates []lyricsCandidate
		err := s.getJSON(ctx, lrclibTimeout, address, &candidates)
		var refused *statusError
		if !errors.As(err, &refused) || !refused.temporary() || attempt == lrclibAttempts {
			return candidates, err
		}
		// LRCLIB limits frequent requests, a short pause is usually enough.
		select {
		case <-ctx.Done():
			return nil, err
		case <-time.After(refused.pause()):
		}
	}
}

// statusError is an answer other than 200.
type statusError struct {
	code       int
	retryAfter time.Duration
}

func (e *statusError) Error() string {
	return fmt.Sprintf("unexpected status %d, retry after %s", e.code, e.retryAfter)
}

func (e *statusError) temporary() bool {
	return e.code == http.StatusTooManyRequests || e.code >= http.StatusInternalServerError
}

func (e *statusError) pause() time.Duration {
	return min(max(e.retryAfter, lrclibMinPause), lrclibMaxPause)
}

// tryLyricsOvh covers for LRCLIB while it does not answer. This source does not
// say which song it has found, so the text must at least contain the title.
func (s *LyricsService) tryLyricsOvh(ctx context.Context, req lyricsRequest) *LyricsResponse {
	if req.artist == "" || req.title == "" {
		return nil
	}
	artist, title := plainName(req.artist), plainName(req.title)
	var answer struct {
		Lyrics string `json:"lyrics"`
	}
	address := fmt.Sprintf("%s/v1/%s/%s", s.lyricsOvhURL, url.PathEscape(artist), url.PathEscape(title))
	if err := s.getJSON(ctx, lyricsOvhTimeout, address, &answer); err != nil {
		s.logger.Warn("lyrics.ovh request failed", zap.Error(err))
		return nil
	}
	if answer.Lyrics == "" || !wordsOf(title).within(wordsOf(answer.Lyrics)) {
		return nil
	}
	return &LyricsResponse{Lyrics: answer.Lyrics, Source: "lyrics.ovh", Artist: artist, Title: title}
}

func (s *LyricsService) getJSON(ctx context.Context, timeout time.Duration, address string, target any) error {
	ctx, cancel := context.WithTimeout(ctx, timeout)
	defer cancel()
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, address, nil)
	if err != nil {
		return err
	}
	req.Header.Set("User-Agent", "lyrics-client/1.0")
	resp, err := s.client.Do(req)
	if err != nil {
		return err
	}
	defer func() {
		if closeErr := resp.Body.Close(); closeErr != nil {
			s.logger.Debug("Failed to close lyrics answer", zap.Error(closeErr))
		}
	}()
	if resp.StatusCode != http.StatusOK {
		refused := &statusError{code: resp.StatusCode}
		if seconds, err := strconv.Atoi(resp.Header.Get("Retry-After")); err == nil {
			refused.retryAfter = time.Duration(seconds) * time.Second
		}
		return refused
	}
	return json.NewDecoder(io.LimitReader(resp.Body, lyricsMaxAnswerBytes)).Decode(target)
}

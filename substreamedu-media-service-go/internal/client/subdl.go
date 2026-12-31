package client

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"

	"github.com/substreamedu/substreamedu-media-service/internal/config"
	"github.com/substreamedu/substreamedu-media-service/internal/dto"
	"go.uber.org/zap"
)

var (
	sharedSubDLClient = &http.Client{
		Timeout:	8 * time.Second,
		Transport: &http.Transport{
			DialContext: func(ctx context.Context, network, addr string) (net.Conn, error) {
				dialer := &net.Dialer{
					Timeout:	5 * time.Second,
					KeepAlive:	30 * time.Second,
				}
				return dialer.DialContext(ctx, "tcp4", addr)
			},
			MaxIdleConns:		100,
			MaxIdleConnsPerHost:	10,
			IdleConnTimeout:	90 * time.Second,
		},
	}
)

type SubDLClient struct {
	cfg	*config.SubDLConfig
	logger	*zap.Logger
}

func NewSubDLClient(cfg *config.SubDLConfig, logger *zap.Logger) *SubDLClient {
	return &SubDLClient{
		cfg:	cfg,
		logger:	logger,
	}
}

func (c *SubDLClient) SearchSubtitles(ctx context.Context, filmName, languages, filmType string, season, episode, year *int, imdbId, tmdbId *string, sdId *int) (*dto.SubDLSearchResponse, error) {
	params := url.Values{}
	params.Add("api_key", c.cfg.APIKey)

	if sdId != nil && *sdId != 0 {
		params.Add("sd_id", strconv.Itoa(*sdId))
	} else if imdbId != nil && *imdbId != "" {
		params.Add("imdb_id", *imdbId)
	} else if tmdbId != nil && *tmdbId != "" {
		params.Add("tmdb_id", *tmdbId)
	} else {
		params.Add("film_name", filmName)
	}

	params.Add("languages", languages)
	params.Add("type", filmType)

	if season != nil {
		params.Add("season_number", strconv.Itoa(*season))
	}
	if episode != nil {
		params.Add("episode_number", strconv.Itoa(*episode))
	}
	if year != nil && *year > 1900 {
		params.Add("year", strconv.Itoa(*year))
	}

	searchURL := fmt.Sprintf("%s/subtitles?%s", c.cfg.BaseURL, params.Encode())

	req, err := http.NewRequestWithContext(ctx, "GET", searchURL, nil)
	if err != nil {
		return nil, withoutRequestURL(err)
	}
	req.Header.Set("User-Agent", "SubStreamEdu/1.0 (+https://substreamedu.com)")
	req.Header.Set("Accept", "application/json")

	resp, err := sharedSubDLClient.Do(req)
	if err != nil {
		return nil, withoutRequestURL(err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("subdl api error: %s", resp.Status)
	}

	var result dto.SubDLSearchResponse
	if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
		return nil, err
	}

	for i := range result.Subtitles {
		result.Subtitles[i].URL = linkPath(result.Subtitles[i].URL)
	}

	return &result, nil
}

// linkPath drops the query and fragment: downloads need only the path.
func linkPath(link string) string {
	if i := strings.IndexAny(link, "?#"); i >= 0 {
		return link[:i]
	}
	return link
}

// withoutRequestURL shortens the error of a failed request to its cause.
func withoutRequestURL(err error) error {
	var urlErr *url.Error
	if errors.As(err, &urlErr) {
		return fmt.Errorf("subdl request failed: %w", urlErr.Err)
	}
	return err
}

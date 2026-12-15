package service

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/prometheus/client_golang/prometheus"
	"github.com/prometheus/client_golang/prometheus/promauto"
	"github.com/redis/go-redis/v9"
	"github.com/substreamedu/substreamedu-media-service/internal/client"
	"github.com/substreamedu/substreamedu-media-service/internal/dto"
	"github.com/substreamedu/substreamedu-media-service/internal/model"
	"github.com/substreamedu/substreamedu-media-service/internal/parser"
	"github.com/substreamedu/substreamedu-media-service/internal/repository"
	"github.com/substreamedu/substreamedu-media-service/internal/staticsubtitles"
	"go.uber.org/zap"
)

var subtitleFetchTotal = promauto.NewCounterVec(prometheus.CounterOpts{
	Name: "substreamedu_subtitle_fetch_total",
	Help: "Total YouTube subtitle fetch outcomes split by source (demo vs youtube) and status.",
}, []string{"source", "status"})

type TranscriptFetcher interface {
	FetchTranscript(ctx context.Context, videoID string) ([]dto.SubtitleResponseDto, error)
}

type SubtitleService struct {
	repo			*repository.SubtitleRepository
	transcriptFetcher	TranscriptFetcher
	redis			*redis.Client
	logger			*zap.Logger
}

func NewSubtitleService(repo *repository.SubtitleRepository, transcriptFetcher TranscriptFetcher, redis *redis.Client, logger *zap.Logger) *SubtitleService {
	return &SubtitleService{
		repo:			repo,
		transcriptFetcher:	transcriptFetcher,
		redis:			redis,
		logger:			logger,
	}
}

func (s *SubtitleService) UploadSubtitles(ctx context.Context, userID uuid.UUID, fileName string, content string) error {
	lines := strings.Split(content, "\n")
	var parsedSubs []dto.SubtitleResponseDto
	if strings.HasSuffix(strings.ToLower(fileName), ".srt") {
		parsedSubs = parser.ParseSrt(lines)
	} else if strings.HasSuffix(strings.ToLower(fileName), ".vtt") {
		parsedSubs = parser.ParseVtt(lines)
	} else {
		return fmt.Errorf("unsupported subtitle format: %s", fileName)
	}

	if len(parsedSubs) == 0 {
		return fmt.Errorf("no cues parsed from subtitle file")
	}

	// Delete old subtitles with the same name if re-uploading
	_ = s.repo.DeleteByUserIdAndName(ctx, userID, fileName)

	var subtitles []model.Subtitle
	for _, ps := range parsedSubs {
		subtitles = append(subtitles, model.Subtitle{
			UserID:		userID,
			Name:		fileName,
			StartTimeMs:	ps.StartTimeMs,
			EndTimeMs:	ps.EndTimeMs,
			Text:		ps.Text,
		})
	}

	err := s.repo.SaveAll(ctx, subtitles)
	if err == nil {
		s.invalidateCache(ctx, userID, fileName)
	}
	return err
}

func (s *SubtitleService) GetSubtitles(ctx context.Context, userID uuid.UUID, name string) ([]string, error) {
	return s.repo.FindTextsByName(ctx, userID, name)
}

func (s *SubtitleService) GetAll(ctx context.Context, userID uuid.UUID) ([]dto.SubtitleDto, error) {
	cacheKey := fmt.Sprintf("subtitles:%s", userID)

	if s.redis != nil {
		cached, err := s.redis.SMembers(ctx, cacheKey).Result()
		if err == nil && len(cached) > 0 {
			var res []dto.SubtitleDto
			for _, n := range cached {
				res = append(res, dto.SubtitleDto{Name: n})
			}
			return res, nil
		}
	}

	names, err := s.repo.FindDistinctSubtitleNames(ctx, userID)
	if err != nil {
		return nil, err
	}

	if s.redis != nil && len(names) > 0 {
		interfaces := make([]interface{}, len(names))
		for i, n := range names {
			interfaces[i] = n
		}
		s.redis.SAdd(ctx, cacheKey, interfaces...)
		s.redis.Expire(ctx, cacheKey, 30*time.Minute)
	}

	var res []dto.SubtitleDto
	for _, n := range names {
		res = append(res, dto.SubtitleDto{Name: n})
	}
	return res, nil
}

func (s *SubtitleService) GetSubtitlesForVideo(ctx context.Context, userID uuid.UUID, name string) ([]dto.SubtitleResponseDto, error) {
	cacheKey := fmt.Sprintf("subtitles:video:%s:%s", userID, name)

	if s.redis != nil {
		cached, err := s.redis.Get(ctx, cacheKey).Bytes()
		if err == nil && len(cached) > 0 {
			var res []dto.SubtitleResponseDto
			if err := json.Unmarshal(cached, &res); err == nil {
				return res, nil
			}
		}
	}

	subs, err := s.repo.FindByUserIdAndNameOrderByStartTimeMs(ctx, userID, name)
	if err != nil {
		return nil, err
	}

	var res []dto.SubtitleResponseDto
	for _, sub := range subs {
		res = append(res, dto.SubtitleResponseDto{
			ID:		sub.ID,
			Name:		sub.Name,
			StartTimeMs:	sub.StartTimeMs,
			EndTimeMs:	sub.EndTimeMs,
			Text:		sub.Text,
		})
	}

	if s.redis != nil && len(res) > 0 {
		if data, err := json.Marshal(res); err == nil {
			s.redis.Set(ctx, cacheKey, data, 24*time.Hour)
		}
	}

	return res, nil
}

func (s *SubtitleService) DeleteByUserIdAndName(ctx context.Context, userID uuid.UUID, name string) error {
	err := s.repo.DeleteByUserIdAndName(ctx, userID, name)
	if err == nil {
		s.invalidateCache(ctx, userID, name)
	}
	return err
}

func (s *SubtitleService) invalidateCache(ctx context.Context, userID uuid.UUID, names ...string) {
	if s.redis != nil {
		cacheKey := fmt.Sprintf("subtitles:%s", userID)
		s.redis.Del(ctx, cacheKey)
		for _, n := range names {
			if n != "" {
				s.redis.Del(ctx, fmt.Sprintf("subtitles:video:%s:%s", userID, n))
			}
		}
	}
}

// GetSubtitlesForYoutubeVideoWithStatus fetches YouTube subtitles and explicitly
// distinguishes ready cues, missing tracks, transient upstream errors, and processing errors.
func (s *SubtitleService) GetSubtitlesForYoutubeVideoWithStatus(ctx context.Context, videoID string) *dto.YoutubeSubtitlesResult {
	if preset, ok := staticsubtitles.Get(videoID); ok {
		subtitleFetchTotal.WithLabelValues(dto.SubtitleSourceDemo, dto.SubtitleStatusReady).Inc()
		if s.logger != nil {
			s.logger.Info("Using embedded preset subtitles for curated video", zap.String("videoId", videoID), zap.Int("count", len(preset)))
		}
		return &dto.YoutubeSubtitlesResult{
			Status:    dto.SubtitleStatusReady,
			Source:    dto.SubtitleSourceDemo,
			Subtitles: preset,
		}
	}

	if s.transcriptFetcher == nil {
		subtitleFetchTotal.WithLabelValues(dto.SubtitleSourceYouTube, dto.SubtitleStatusTransientError).Inc()
		if s.logger != nil {
			s.logger.Warn("Transcript fetcher not initialized", zap.String("videoId", videoID))
		}
		return &dto.YoutubeSubtitlesResult{
			Status:    dto.SubtitleStatusTransientError,
			Source:    dto.SubtitleSourceYouTube,
			Message:   "Subtitle service is temporarily unavailable. Please try again.",
			Subtitles: []dto.SubtitleResponseDto{},
			Retryable: true,
		}
	}

	result, err := s.transcriptFetcher.FetchTranscript(ctx, videoID)
	if err != nil {
		switch {
		case errors.Is(err, client.ErrNoSubtitleTrack):
			subtitleFetchTotal.WithLabelValues(dto.SubtitleSourceYouTube, dto.SubtitleStatusNoTrack).Inc()
			return &dto.YoutubeSubtitlesResult{
				Status:    dto.SubtitleStatusNoTrack,
				Source:    dto.SubtitleSourceYouTube,
				Message:   "No subtitles found for this video.",
				Subtitles: []dto.SubtitleResponseDto{},
				Retryable: false,
			}
		case errors.Is(err, client.ErrSubtitleProcessing):
			subtitleFetchTotal.WithLabelValues(dto.SubtitleSourceYouTube, dto.SubtitleStatusProcessingError).Inc()
			if s.logger != nil {
				s.logger.Error("Failed to process YouTube transcript payload", zap.String("videoId", videoID), zap.Error(err))
			}
			return &dto.YoutubeSubtitlesResult{
				Status:    dto.SubtitleStatusProcessingError,
				Source:    dto.SubtitleSourceYouTube,
				Message:   "Subtitles could not be processed for this video.",
				Subtitles: []dto.SubtitleResponseDto{},
				Retryable: false,
			}
		default:
			subtitleFetchTotal.WithLabelValues(dto.SubtitleSourceYouTube, dto.SubtitleStatusTransientError).Inc()
			if s.logger != nil {
				s.logger.Error("Transient failure fetching YouTube transcript", zap.String("videoId", videoID), zap.Error(err))
			}
			return &dto.YoutubeSubtitlesResult{
				Status:    dto.SubtitleStatusTransientError,
				Source:    dto.SubtitleSourceYouTube,
				Message:   "Temporarily unable to load subtitles. Please try again.",
				Subtitles: []dto.SubtitleResponseDto{},
				Retryable: true,
			}
		}
	}

	if len(result) == 0 {
		subtitleFetchTotal.WithLabelValues(dto.SubtitleSourceYouTube, dto.SubtitleStatusNoTrack).Inc()
		return &dto.YoutubeSubtitlesResult{
			Status:    dto.SubtitleStatusNoTrack,
			Source:    dto.SubtitleSourceYouTube,
			Message:   "No subtitles found for this video.",
			Subtitles: []dto.SubtitleResponseDto{},
			Retryable: false,
		}
	}

	subtitleFetchTotal.WithLabelValues(dto.SubtitleSourceYouTube, dto.SubtitleStatusReady).Inc()
	return &dto.YoutubeSubtitlesResult{
		Status:    dto.SubtitleStatusReady,
		Source:    dto.SubtitleSourceYouTube,
		Subtitles: result,
	}
}

// GetSubtitlesForYoutubeVideo returns YouTube subtitle cues or a typed fetch/processing error.
func (s *SubtitleService) GetSubtitlesForYoutubeVideo(ctx context.Context, videoID string) ([]dto.SubtitleResponseDto, error) {
	res := s.GetSubtitlesForYoutubeVideoWithStatus(ctx, videoID)
	switch res.Status {
	case dto.SubtitleStatusTransientError:
		return nil, client.ErrSubtitleTransient
	case dto.SubtitleStatusProcessingError:
		return nil, client.ErrSubtitleProcessing
	default:
		return res.Subtitles, nil
	}
}

func (s *SubtitleService) CountUploadedSubtitles(ctx context.Context, userID uuid.UUID) (int, error) {
	return s.repo.CountDistinctNamesByUserId(ctx, userID)
}

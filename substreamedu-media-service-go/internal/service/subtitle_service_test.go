package service

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"testing"

	"github.com/google/uuid"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"github.com/substreamedu/substreamedu-media-service/internal/client"
	"github.com/substreamedu/substreamedu-media-service/internal/dto"
	"go.uber.org/zap"
)

func TestSubtitleCache_Serialization(t *testing.T) {
	subs := []dto.SubtitleResponseDto{
		{
			ID:          1,
			Name:        "Raya.and.the.Last.Dragon.2021.srt",
			StartTimeMs: 12000,
			EndTimeMs:   14500,
			Text:        "Long ago, in the fantasy world of Kumandra...",
		},
		{
			ID:          2,
			Name:        "Raya.and.the.Last.Dragon.2021.srt",
			StartTimeMs: 15000,
			EndTimeMs:   18000,
			Text:        "Humans and dragons lived together in harmony.",
		},
	}

	data, err := json.Marshal(subs)
	assert.NoError(t, err)

	var restored []dto.SubtitleResponseDto
	err = json.Unmarshal(data, &restored)
	assert.NoError(t, err)
	assert.Len(t, restored, 2)
	assert.Equal(t, subs[0].ID, restored[0].ID)
	assert.Equal(t, subs[0].Name, restored[0].Name)
	assert.Equal(t, subs[0].StartTimeMs, restored[0].StartTimeMs)
	assert.Equal(t, subs[0].EndTimeMs, restored[0].EndTimeMs)
	assert.Equal(t, subs[0].Text, restored[0].Text)
	assert.Equal(t, subs[1].Text, restored[1].Text)
}

func TestSubtitleCache_CacheKeyFormat(t *testing.T) {
	userID := uuid.New()
	fileName := "Raya.and.the.Last.Dragon.2021.srt"

	expectedKey := fmt.Sprintf("subtitles:video:%s:%s", userID, fileName)
	assert.Contains(t, expectedKey, userID.String())
	assert.Contains(t, expectedKey, fileName)
	assert.True(t, len(expectedKey) > len(fileName))
}

func TestSubtitleCache_NilRedisSafety(t *testing.T) {
	s := &SubtitleService{
		redis: nil,
	}

	testUserID := uuid.New()
	assert.NotPanics(t, func() {
		s.invalidateCache(context.Background(), testUserID)
		s.invalidateCache(context.Background(), testUserID, "test.srt")
		s.invalidateCache(context.Background(), testUserID, "test.srt", "another.srt")
	})
}

func TestSubtitleCache_InvalidateCache_EmptyNameIgnored(t *testing.T) {
	s := &SubtitleService{
		redis: nil,
	}

	testUserID := uuid.New()
	assert.NotPanics(t, func() {
		s.invalidateCache(context.Background(), testUserID, "")
	})
}

type stubTranscriptFetcher struct {
	err   error
	res   []dto.SubtitleResponseDto
	calls int
}

func (f *stubTranscriptFetcher) FetchTranscript(_ context.Context, _ string) ([]dto.SubtitleResponseDto, error) {
	f.calls++
	return f.res, f.err
}

func TestSubtitleService_YoutubeFetchStatesAndCuratedDemos(t *testing.T) {
	curatedIDs := []string{"hsUkTQ1YTOQ", "d9gkFenaKFs", "BnRub9D5Ch8", "b5DOQ7iOzO4"}

	t.Run("all four curated demos return ready with source=demo without calling upstream fetcher", func(t *testing.T) {
		fetcher := &stubTranscriptFetcher{err: errors.New("upstream down")}
		svc := NewSubtitleService(nil, fetcher, nil, zap.NewNop())

		for _, id := range curatedIDs {
			res := svc.GetSubtitlesForYoutubeVideoWithStatus(context.Background(), id)
			require.Equal(t, dto.SubtitleStatusReady, res.Status, "demo %s should be ready", id)
			assert.Equal(t, dto.SubtitleSourceDemo, res.Source)
			assert.NotEmpty(t, res.Subtitles)
		}
		assert.Equal(t, 0, fetcher.calls, "curated demos must never hit upstream fetcher")
	})

	t.Run("nil transcript fetcher returns transient_error instead of empty success", func(t *testing.T) {
		svc := NewSubtitleService(nil, nil, nil, zap.NewNop())
		res := svc.GetSubtitlesForYoutubeVideoWithStatus(context.Background(), "abcdefghijk")
		assert.Equal(t, dto.SubtitleStatusTransientError, res.Status)
		assert.Equal(t, dto.SubtitleSourceYouTube, res.Source)
		assert.True(t, res.Retryable)
		assert.Empty(t, res.Subtitles)
	})

	t.Run("confirmed no_track returns no_track status", func(t *testing.T) {
		fetcher := &stubTranscriptFetcher{err: client.ErrNoSubtitleTrack}
		svc := NewSubtitleService(nil, fetcher, nil, zap.NewNop())
		res := svc.GetSubtitlesForYoutubeVideoWithStatus(context.Background(), "abcdefghijk")
		assert.Equal(t, dto.SubtitleStatusNoTrack, res.Status)
		assert.False(t, res.Retryable)
	})

	t.Run("upstream timeout/network error returns transient_error with retryable=true", func(t *testing.T) {
		fetcher := &stubTranscriptFetcher{err: fmt.Errorf("%w: timeout", client.ErrSubtitleTransient)}
		svc := NewSubtitleService(nil, fetcher, nil, zap.NewNop())
		res := svc.GetSubtitlesForYoutubeVideoWithStatus(context.Background(), "abcdefghijk")
		assert.Equal(t, dto.SubtitleStatusTransientError, res.Status)
		assert.True(t, res.Retryable)
	})

	t.Run("malformed caption payload returns processing_error with retryable=false", func(t *testing.T) {
		fetcher := &stubTranscriptFetcher{err: client.ErrSubtitleProcessing}
		svc := NewSubtitleService(nil, fetcher, nil, zap.NewNop())
		res := svc.GetSubtitlesForYoutubeVideoWithStatus(context.Background(), "abcdefghijk")
		assert.Equal(t, dto.SubtitleStatusProcessingError, res.Status)
		assert.False(t, res.Retryable)
	})

	t.Run("arbitrary video with cues returns ready with source=youtube", func(t *testing.T) {
		fetcher := &stubTranscriptFetcher{
			res: []dto.SubtitleResponseDto{{ID: 1, StartTimeMs: 1000, EndTimeMs: 3000, Text: "Hello world"}},
		}
		svc := NewSubtitleService(nil, fetcher, nil, zap.NewNop())
		res := svc.GetSubtitlesForYoutubeVideoWithStatus(context.Background(), "abcdefghijk")
		assert.Equal(t, dto.SubtitleStatusReady, res.Status)
		assert.Equal(t, dto.SubtitleSourceYouTube, res.Source)
		assert.Len(t, res.Subtitles, 1)
	})
}

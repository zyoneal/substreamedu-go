package handler

import (
	"io"
	"net/http"
	"regexp"
	"strconv"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/substreamedu/substreamedu-media-service/internal/dto"
	"github.com/substreamedu/substreamedu-media-service/internal/service"
)

var ytVideoIDRegex = regexp.MustCompile(`^[a-zA-Z0-9_][a-zA-Z0-9_-]{10}$`)
var extSubtitleIDRegex = regexp.MustCompile(`^[a-zA-Z0-9_][a-zA-Z0-9_-]{0,63}$`)

type MediaHandler struct {
	youtubeService		*service.YouTubeService
	subtitleService		*service.SubtitleService
	externalSubtitleService	*service.ExternalSubtitleService
	aiMediaService		*service.AiMediaService
	lyricsService		*service.LyricsService
}

func NewMediaHandler(
	yt *service.YouTubeService,
	ss *service.SubtitleService,
	es *service.ExternalSubtitleService,
	ai *service.AiMediaService,
	ls *service.LyricsService,
) *MediaHandler {
	return &MediaHandler{
		youtubeService:			yt,
		subtitleService:		ss,
		externalSubtitleService:	es,
		aiMediaService:			ai,
		lyricsService:			ls,
	}
}

func (h *MediaHandler) respondError(c *gin.Context, code int, message string) {
	c.JSON(code, dto.ApiResponse{
		Success:	false,
		Message:	message,
		Timestamp:	time.Now(),
	})
}

func (h *MediaHandler) respondSuccess(c *gin.Context, data interface{}) {
	c.JSON(http.StatusOK, dto.ApiResponse{
		Success:	true,
		Data:		data,
		Timestamp:	time.Now(),
	})
}

func (h *MediaHandler) getUserId(c *gin.Context) (uuid.UUID, bool) {
	// SECURITY: userId must come exclusively from verified JWT claims.
	// Never trust client-supplied X-User-Id headers or ?userId= query params.
	if authIDVal, exists := c.Get("userID"); exists {
		if uid, ok := authIDVal.(uuid.UUID); ok && uid != uuid.Nil {
			return uid, true
		}
		if uidStr, ok := authIDVal.(string); ok && uidStr != "" {
			if uid, err := uuid.Parse(uidStr); err == nil {
				return uid, true
			}
		}
	}

	h.respondError(c, http.StatusUnauthorized, "Authentication required")
	return uuid.Nil, false
}

func (h *MediaHandler) getOptionalUserId(c *gin.Context) *uuid.UUID {
	// SECURITY: userId must come exclusively from verified JWT claims.
	if authIDVal, exists := c.Get("userID"); exists {
		if uid, ok := authIDVal.(uuid.UUID); ok && uid != uuid.Nil {
			return &uid
		}
		if uidStr, ok := authIDVal.(string); ok && uidStr != "" {
			if uid, err := uuid.Parse(uidStr); err == nil {
				return &uid
			}
		}
	}
	return nil
}

type PublicMediaData struct {
	Title            string              `json:"title"`
	ArtistOrCreator  string              `json:"artistOrCreator"`
	Type             string              `json:"type"`
	CoverImageUrl    string              `json:"coverImageUrl"`
	Snippet          []string            `json:"snippet"`
	HighlightedWords []map[string]string `json:"highlightedWords"`
	Slug             string              `json:"slug"`
}

func (h *MediaHandler) GetPublicMedia(c *gin.Context) {
	slug := c.Param("slug")
	
	// Mock database for programmatic SEO landing pages (to be replaced with real DB query)
	mockDatabase := map[string]PublicMediaData{
		"shape-of-you-ed-sheeran": {
			Slug: "shape-of-you-ed-sheeran",
			Title: "Shape of You",
			ArtistOrCreator: "Ed Sheeran",
			Type: "song",
			CoverImageUrl: "https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?auto=format&fit=crop&q=80&w=800",
			Snippet: []string{"The club isn't the best place to find a lover", "So the bar is where I go"},
			HighlightedWords: []map[string]string{
				{"word": "lover", "transcription": "/ˈlʌv.ər/", "translation": "возлюбленный / любимый"},
			},
		},
		"interstellar-docking-scene": {
			Slug: "interstellar-docking-scene",
			Title: "Interstellar (Docking Scene)",
			ArtistOrCreator: "Christopher Nolan",
			Type: "movie",
			CoverImageUrl: "https://images.unsplash.com/photo-1451187580459-43490279c0fa?auto=format&fit=crop&q=80&w=800",
			Snippet: []string{"Cooper: CASE, if I black out, you take the stick."},
			HighlightedWords: []map[string]string{
				{"word": "black out", "transcription": "/blæk aʊt/", "translation": "потерять сознание"},
			},
		},
	}

	data, exists := mockDatabase[slug]
	if !exists {
		h.respondError(c, http.StatusNotFound, "Content not found")
		return
	}

	h.respondSuccess(c, data)
}

func (h *MediaHandler) SearchYoutube(c *gin.Context) {
	query := c.Query("q")
	if query == "" {
		h.respondError(c, http.StatusBadRequest, "query is required")
		return
	}

	videos, err := h.youtubeService.SearchVideos(c.Request.Context(), query)
	if err != nil {
		h.respondError(c, http.StatusInternalServerError, err.Error())
		return
	}
	if videos == nil {
		videos = []dto.YoutubeVideoDto{}
	}
	h.respondSuccess(c, videos)
}

func (h *MediaHandler) GetYoutubeVideo(c *gin.Context) {
	videoID := c.Param("videoId")
	if !ytVideoIDRegex.MatchString(videoID) {
		h.respondError(c, http.StatusBadRequest, "invalid videoId format: must be 11-character YouTube video ID")
		return
	}
	video, err := h.youtubeService.GetVideoInfo(c.Request.Context(), videoID)
	if err != nil {
		h.respondError(c, http.StatusInternalServerError, err.Error())
		return
	}
	h.respondSuccess(c, video)
}

func (h *MediaHandler) GetYoutubeVideoInfo(c *gin.Context) {
	videoID := c.Query("videoId")
	if videoID == "" || !ytVideoIDRegex.MatchString(videoID) {
		h.respondError(c, http.StatusBadRequest, "videoId is required and must be 11-character YouTube video ID")
		return
	}
	video, err := h.youtubeService.GetVideoInfo(c.Request.Context(), videoID)
	if err != nil {
		h.respondError(c, http.StatusInternalServerError, err.Error())
		return
	}
	h.respondSuccess(c, video)
}

func (h *MediaHandler) GetYoutubeClip(c *gin.Context) {
	videoID := c.Param("videoId")
	if !ytVideoIDRegex.MatchString(videoID) {
		h.respondError(c, http.StatusBadRequest, "invalid videoId format: must be 11-character YouTube video ID")
		return
	}

	startSec, errStart := strconv.ParseFloat(c.DefaultQuery("start", "0"), 64)
	endSec, errEnd := strconv.ParseFloat(c.DefaultQuery("end", "10"), 64)
	if errStart != nil || errEnd != nil || startSec < 0 || endSec <= startSec || (endSec-startSec) > 60 {
		h.respondError(c, http.StatusBadRequest, "invalid clip range: start must be >= 0, end > start, and maximum clip length is 60 seconds")
		return
	}

	filePath, err := h.youtubeService.GetClip(c.Request.Context(), videoID, startSec, endSec)
	if err != nil {
		h.respondError(c, http.StatusInternalServerError, err.Error())
		return
	}

	c.Header("Access-Control-Allow-Origin", "*")
	c.Header("Access-Control-Allow-Methods", "GET, HEAD, OPTIONS")
	c.Header("Access-Control-Allow-Headers", "Range, Origin, Content-Type, Accept")
	c.Header("Access-Control-Expose-Headers", "Content-Length, Content-Range, Accept-Ranges")
	c.Header("Cache-Control", "private, max-age=86400")
	c.Header("Content-Type", "video/mp4")
	http.ServeFile(c.Writer, c.Request, filePath)
}

func (h *MediaHandler) GetSubtitles(c *gin.Context) {
	userID, ok := h.getUserId(c)
	if !ok {
		return
	}
	name := c.Param("name")
	texts, err := h.subtitleService.GetSubtitles(c.Request.Context(), userID, name)
	if err != nil {
		h.respondError(c, http.StatusInternalServerError, err.Error())
		return
	}
	if texts == nil {
		texts = []string{}
	}
	h.respondSuccess(c, texts)
}

func (h *MediaHandler) GenerateAiText(c *gin.Context) {
	var req dto.GenerateTextRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		h.respondError(c, http.StatusBadRequest, err.Error())
		return
	}
	text, err := h.aiMediaService.GenerateEducationalText(c.Request.Context(), req)
	if err != nil {
		h.respondError(c, http.StatusInternalServerError, err.Error())
		return
	}
	h.respondSuccess(c, gin.H{"text": text})
}

const maxLyricsQueryBytes = 2048

func (h *MediaHandler) GetLyrics(c *gin.Context) {
	artist, title, query := c.Query("artist"), c.Query("title"), c.Query("query")
	if title == "" {
		h.respondError(c, http.StatusBadRequest, "title is required")
		return
	}
	if len(artist)+len(title)+len(query) > maxLyricsQueryBytes {
		h.respondError(c, http.StatusBadRequest, "song name is too long")
		return
	}
	res, err := h.lyricsService.GetLyrics(c.Request.Context(), artist, title, query)
	if err != nil {
		h.respondError(c, http.StatusServiceUnavailable, "lyrics are temporarily unavailable")
		return
	}
	if res == nil {
		h.respondError(c, http.StatusNotFound, "lyrics not found")
		return
	}
	h.respondSuccess(c, res)
}

const maxSubtitleUploadSize = 5 * 1024 * 1024 // 5MB

func (h *MediaHandler) UploadSubtitles(c *gin.Context) {
	userID, ok := h.getUserId(c)
	if !ok {
		return
	}

	file, err := c.FormFile("file")
	if err != nil {
		h.respondError(c, http.StatusBadRequest, "file is required")
		return
	}

	if file.Size > maxSubtitleUploadSize {
		h.respondError(c, http.StatusRequestEntityTooLarge, "file too large, maximum size is 5MB")
		return
	}

	f, err := file.Open()
	if err != nil {
		h.respondError(c, http.StatusInternalServerError, err.Error())
		return
	}
	defer f.Close()

	limitedReader := io.LimitReader(f, maxSubtitleUploadSize+1)
	buf, err := io.ReadAll(limitedReader)
	if err != nil {
		h.respondError(c, http.StatusInternalServerError, "failed to read subtitle file")
		return
	}

	if int64(len(buf)) > maxSubtitleUploadSize {
		h.respondError(c, http.StatusRequestEntityTooLarge, "file too large, maximum size is 5MB")
		return
	}

	err = h.subtitleService.UploadSubtitles(c.Request.Context(), userID, file.Filename, string(buf))
	if err != nil {
		h.respondError(c, http.StatusInternalServerError, err.Error())
		return
	}

	h.respondSuccess(c, gin.H{"message": "subtitles uploaded successfully"})
}

func (h *MediaHandler) GetAllSubtitles(c *gin.Context) {
	uid := h.getOptionalUserId(c)
	if uid == nil {
		h.respondSuccess(c, []dto.SubtitleDto{})
		return
	}

	res, err := h.subtitleService.GetAll(c.Request.Context(), *uid)
	if err != nil {
		h.respondError(c, http.StatusInternalServerError, err.Error())
		return
	}
	if res == nil {
		res = []dto.SubtitleDto{}
	}
	h.respondSuccess(c, res)
}

func (h *MediaHandler) DeleteSubtitle(c *gin.Context) {
	userID, ok := h.getUserId(c)
	if !ok {
		return
	}
	name := c.Param("name")
	h.subtitleService.DeleteByUserIdAndName(c.Request.Context(), userID, name)
	c.Status(http.StatusNoContent)
}

func (h *MediaHandler) GetSubtitlesForVideo(c *gin.Context) {
	uid := h.getOptionalUserId(c)
	if uid == nil {
		h.respondSuccess(c, []dto.SubtitleResponseDto{})
		return
	}

	name := c.Param("name")
	res, err := h.subtitleService.GetSubtitlesForVideo(c.Request.Context(), *uid, name)
	if err != nil {
		h.respondError(c, http.StatusInternalServerError, err.Error())
		return
	}
	if res == nil {
		res = []dto.SubtitleResponseDto{}
	}
	h.respondSuccess(c, res)
}

func (h *MediaHandler) GetSubtitlesForYoutubeVideo(c *gin.Context) {
	videoID := c.Param("videoId")
	if !ytVideoIDRegex.MatchString(videoID) {
		h.respondError(c, http.StatusBadRequest, "invalid videoId format: must be 11-character YouTube video ID")
		return
	}
	res := h.subtitleService.GetSubtitlesForYoutubeVideoWithStatus(c.Request.Context(), videoID)
	c.Header("X-Subtitle-Status", res.Status)
	c.Header("X-Subtitle-Source", res.Source)

	switch res.Status {
	case dto.SubtitleStatusTransientError:
		retryable := true
		c.JSON(http.StatusServiceUnavailable, dto.ApiResponse{
			Success:   false,
			Code:      dto.SubtitleCodeTransientError,
			Retryable: &retryable,
			Message:   res.Message,
			Timestamp: time.Now(),
		})
	case dto.SubtitleStatusProcessingError:
		retryable := false
		c.JSON(http.StatusUnprocessableEntity, dto.ApiResponse{
			Success:   false,
			Code:      dto.SubtitleCodeProcessingError,
			Retryable: &retryable,
			Message:   res.Message,
			Timestamp: time.Now(),
		})
	default:
		subs := res.Subtitles
		if subs == nil {
			subs = []dto.SubtitleResponseDto{}
		}
		h.respondSuccess(c, subs)
	}
}

func (h *MediaHandler) SearchExternalSubtitles(c *gin.Context) {
	filmName := c.Query("filmName")
	languages := c.Query("languages")
	filmType := c.Query("type")
	imdbId := c.Query("imdbId")
	tmdbId := c.Query("tmdbId")

	if languages == "" {
		languages = "EN"
	}
	if filmType == "" {
		filmType = "movie"
	}

	var season, episode *int
	if s := c.Query("seasonNumber"); s != "" {
		val, _ := strconv.Atoi(s)
		season = &val
	}
	if e := c.Query("episodeNumber"); e != "" {
		val, _ := strconv.Atoi(e)
		episode = &val
	}

	var imdbIdPtr, tmdbIdPtr *string
	if imdbId != "" {
		imdbIdPtr = &imdbId
	}
	if tmdbId != "" {
		tmdbIdPtr = &tmdbId
	}

	var sdIdPtr *int
	if s := c.Query("sdId"); s != "" {
		val, _ := strconv.Atoi(s)
		sdIdPtr = &val
	}

	var yearPtr *int
	if y := c.Query("year"); y != "" {
		val, _ := strconv.Atoi(y)
		if val > 1900 {
			yearPtr = &val
		}
	}

	res, err := h.externalSubtitleService.SearchSubtitles(c.Request.Context(), filmName, languages, filmType, season, episode, yearPtr, imdbIdPtr, tmdbIdPtr, sdIdPtr)
	if err != nil {
		h.respondError(c, http.StatusInternalServerError, "Failed to search external subtitles")
		return
	}
	if res == nil {
		res = &dto.SubtitleSearchResponse{Subtitles: []dto.SubtitleItem{}, Results: []dto.SearchResult{}}
	}
	h.respondSuccess(c, res)
}

func (h *MediaHandler) DownloadExternalSubtitle(c *gin.Context) {
	subtitleID := c.Param("id")
	if !extSubtitleIDRegex.MatchString(subtitleID) {
		h.respondError(c, http.StatusBadRequest, "invalid subtitle ID format: must be alphanumeric")
		return
	}
	data, err := h.externalSubtitleService.DownloadSubtitle(c.Request.Context(), subtitleID)
	if err != nil {
		h.respondError(c, http.StatusInternalServerError, err.Error())
		return
	}

	c.Header("Content-Disposition", "attachment; filename="+subtitleID+".zip")
	c.Data(http.StatusOK, "application/zip", data)
}

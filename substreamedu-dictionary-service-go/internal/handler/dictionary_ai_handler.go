package handler

import (
	"context"
	"errors"
	"io"
	"net/http"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	json "github.com/goccy/go-json"
	"github.com/google/uuid"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/client"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/dto"
	"go.uber.org/zap"
)

func (h *DictionaryHandler) GenerateTextByLevel(c *gin.Context) {
	var req dto.GenerateTextRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, dto.ApiResponse{Status: "error", Message: err.Error()})
		return
	}

	ctx, cancel := context.WithTimeout(c.Request.Context(), 15*time.Second)
	defer cancel()

	result, err := h.aiService.GenerateTextByLevel(ctx, req.CefrLevel, req.Language, req.Topic)
	if err != nil {
		if errors.Is(err, context.DeadlineExceeded) || errors.Is(ctx.Err(), context.DeadlineExceeded) {
			c.JSON(http.StatusGatewayTimeout, dto.ApiResponse{
				Status:  "error",
				Message: "AI generation timed out after 15 seconds. Please try again with shorter content.",
			})
			return
		}
		c.JSON(http.StatusInternalServerError, dto.ApiResponse{Status: "error", Message: err.Error()})
		return
	}

	c.JSON(http.StatusOK, dto.ApiResponse{Status: "success", Data: result})
}

func (h *DictionaryHandler) GenerateCohesiveText(c *gin.Context) {
	var req dto.GenerateCohesiveTextRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, dto.ApiResponse{Status: "error", Message: err.Error()})
		return
	}

	ctx, cancel := context.WithTimeout(c.Request.Context(), 15*time.Second)
	defer cancel()

	result, err := h.aiService.GenerateCohesiveText(ctx, req)
	if err != nil {
		if errors.Is(err, context.DeadlineExceeded) || errors.Is(ctx.Err(), context.DeadlineExceeded) {
			c.JSON(http.StatusGatewayTimeout, dto.ApiResponse{
				Status:  "error",
				Message: "AI generation timed out after 15 seconds. Please try again with shorter content.",
			})
			return
		}
		c.JSON(http.StatusInternalServerError, dto.ApiResponse{Status: "error", Message: err.Error()})
		return
	}

	c.JSON(http.StatusOK, dto.ApiResponse{Status: "success", Data: result})
}

func (h *DictionaryHandler) GenerateQuestions(c *gin.Context) {
	var req dto.GenerateCohesiveTextRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, dto.ApiResponse{Status: "error", Message: err.Error()})
		return
	}

	ctx, cancel := context.WithTimeout(c.Request.Context(), 15*time.Second)
	defer cancel()

	result, err := h.aiService.GenerateQuestions(ctx, req)
	if err != nil {
		if errors.Is(err, context.DeadlineExceeded) || errors.Is(ctx.Err(), context.DeadlineExceeded) {
			c.JSON(http.StatusGatewayTimeout, dto.ApiResponse{
				Status:  "error",
				Message: "AI generation timed out after 15 seconds. Please try again with shorter content.",
			})
			return
		}
		c.JSON(http.StatusInternalServerError, dto.ApiResponse{Status: "error", Message: err.Error()})
		return
	}

	c.JSON(http.StatusOK, dto.ApiResponse{Status: "success", Data: result})
}

func (h *DictionaryHandler) GenerateSessionSummary(c *gin.Context) {
	var req dto.SessionSummaryRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, dto.ApiResponse{Status: "error", Message: err.Error()})
		return
	}

	ctx, cancel := context.WithTimeout(c.Request.Context(), 45*time.Second)
	defer cancel()

	result, err := h.aiService.GenerateSessionSummary(ctx, req)
	if err != nil {
		if errors.Is(err, context.DeadlineExceeded) || errors.Is(ctx.Err(), context.DeadlineExceeded) {
			c.JSON(http.StatusGatewayTimeout, dto.ApiResponse{
				Status:  "error",
				Message: "AI generation timed out after 45 seconds. Please try again with shorter content.",
			})
			return
		}
		c.JSON(http.StatusInternalServerError, dto.ApiResponse{Status: "error", Message: err.Error()})
		return
	}

	c.JSON(http.StatusOK, dto.ApiResponse{Status: "success", Data: result})
}

func (h *DictionaryHandler) GeneratePracticeExercises(c *gin.Context) {
	var req dto.PracticeExercisesRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, dto.ApiResponse{Status: "error", Message: err.Error()})
		return
	}

	ctx, cancel := context.WithTimeout(c.Request.Context(), 15*time.Second)
	defer cancel()

	result, err := h.aiService.GeneratePracticeExercises(ctx, req)
	if err != nil {
		if errors.Is(err, context.DeadlineExceeded) || errors.Is(ctx.Err(), context.DeadlineExceeded) {
			c.JSON(http.StatusGatewayTimeout, dto.ApiResponse{
				Status:  "error",
				Message: "Practice exercise generation timed out after 15 seconds.",
			})
			return
		}
		c.JSON(http.StatusInternalServerError, dto.ApiResponse{Status: "error", Message: err.Error()})
		return
	}

	c.JSON(http.StatusOK, dto.ApiResponse{Status: "success", Data: result})
}

func (h *DictionaryHandler) EvaluateSentence(c *gin.Context) {
	var req dto.EvaluateSentenceRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, dto.ApiResponse{Status: "error", Message: err.Error()})
		return
	}

	if strings.TrimSpace(req.Sentence) == "" {
		c.JSON(http.StatusBadRequest, dto.ApiResponse{Status: "error", Message: "sentence must not be empty"})
		return
	}

	if req.PracticeStep != "" && (len(req.Words) != 1 || strings.TrimSpace(req.Words[0].Word) == "" ||
		(req.PracticeStep == "dialogue" && strings.TrimSpace(req.PartnerLine) == "")) {
		c.JSON(http.StatusBadRequest, dto.ApiResponse{Status: "error", Message: "Invalid session exercise"})
		return
	}

	if len(req.Words) > 5 {
		c.JSON(http.StatusBadRequest, dto.ApiResponse{Status: "error", Message: "at most 5 target words are supported"})
		return
	}

	hasTargetWord := strings.TrimSpace(req.Word) != ""
	for _, item := range req.Words {
		if strings.TrimSpace(item.Word) != "" {
			hasTargetWord = true
			break
		}
	}
	if !hasTargetWord {
		c.JSON(http.StatusBadRequest, dto.ApiResponse{Status: "error", Message: "at least one target word is required"})
		return
	}

	timeout := 15 * time.Second
	if req.PracticeStep != "" {
		timeout = 9 * time.Second
	}
	ctx, cancel := context.WithTimeout(c.Request.Context(), timeout)
	defer cancel()

	result, err := h.aiService.EvaluateSentence(ctx, req)
	if err != nil {
		if req.PracticeStep != "" {
			c.JSON(http.StatusServiceUnavailable, dto.ApiResponse{Status: "error", Message: "Feedback unavailable"})
			return
		}
		if errors.Is(err, context.DeadlineExceeded) || errors.Is(ctx.Err(), context.DeadlineExceeded) {
			c.JSON(http.StatusGatewayTimeout, dto.ApiResponse{
				Status:  "error",
				Message: "Sentence evaluation timed out after 15 seconds.",
			})
			return
		}
		c.JSON(http.StatusInternalServerError, dto.ApiResponse{Status: "error", Message: err.Error()})
		return
	}

	c.JSON(http.StatusOK, dto.ApiResponse{Status: "success", Data: result})
}

// VoiceEvaluateSentence transcribes a short learner audio clip via Groq Whisper and evaluates
// spoken usage of 1–3 target lexemes (Spec 130).
func (h *DictionaryHandler) VoiceEvaluateSentence(c *gin.Context) {
	userID, ok := h.getUserId(c)
	if !ok {
		return
	}

	// Enforce 2 MB audio ceiling (+ 64 KB multipart overhead)
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, client.MaxAudioBytes+64*1024)
	if err := c.Request.ParseMultipartForm(client.MaxAudioBytes + 64*1024); err != nil {
		var maxErr *http.MaxBytesError
		if errors.As(err, &maxErr) {
			c.JSON(http.StatusRequestEntityTooLarge, dto.ApiResponse{Status: "error", Message: "audio exceeds 2 MB limit"})
			return
		}
		c.JSON(http.StatusBadRequest, dto.ApiResponse{Status: "error", Message: "invalid multipart form"})
		return
	}

	file, header, err := c.Request.FormFile("audio")
	if err != nil {
		c.JSON(http.StatusBadRequest, dto.ApiResponse{Status: "error", Message: "audio file is required"})
		return
	}
	defer func() {
		if closeErr := file.Close(); closeErr != nil {
			return
		}
	}()

	audioBytes, err := io.ReadAll(io.LimitReader(file, client.MaxAudioBytes+1))
	if err != nil {
		c.JSON(http.StatusBadRequest, dto.ApiResponse{Status: "error", Message: "failed to read audio upload"})
		return
	}
	if len(audioBytes) == 0 {
		c.JSON(http.StatusBadRequest, dto.ApiResponse{Status: "error", Message: "audio payload is empty"})
		return
	}
	if len(audioBytes) > client.MaxAudioBytes {
		c.JSON(http.StatusRequestEntityTooLarge, dto.ApiResponse{Status: "error", Message: "audio exceeds 2 MB limit"})
		return
	}

	contentType := header.Header.Get("Content-Type")
	if contentType == "" {
		contentType = http.DetectContentType(audioBytes)
	}
	if _, _, ok := client.NormalizeAudioMIME(contentType); !ok {
		c.JSON(http.StatusBadRequest, dto.ApiResponse{Status: "error", Message: "unsupported audio MIME type"})
		return
	}

	var targets []dto.EvaluateSentenceTargetWord
	if rawWords := strings.TrimSpace(c.PostForm("words")); rawWords != "" {
		if err := json.Unmarshal([]byte(rawWords), &targets); err != nil {
			c.JSON(http.StatusBadRequest, dto.ApiResponse{Status: "error", Message: "words must be a valid JSON array"})
			return
		}
	} else if singleWord := strings.TrimSpace(c.PostForm("word")); singleWord != "" {
		targets = []dto.EvaluateSentenceTargetWord{
			{Word: singleWord, Meaning: strings.TrimSpace(c.PostForm("meaning"))},
		}
	}

	filtered := make([]dto.EvaluateSentenceTargetWord, 0, len(targets))
	for _, t := range targets {
		if strings.TrimSpace(t.Word) != "" {
			filtered = append(filtered, t)
		}
	}
	if len(filtered) == 0 {
		c.JSON(http.StatusBadRequest, dto.ApiResponse{Status: "error", Message: "at least one target word is required"})
		return
	}
	if len(filtered) > 3 {
		c.JSON(http.StatusBadRequest, dto.ApiResponse{Status: "error", Message: "at most 3 target words are supported for voice recall"})
		return
	}

	learningLang := strings.TrimSpace(c.PostForm("learningLanguage"))
	if learningLang == "" {
		learningLang = strings.TrimSpace(c.PostForm("language"))
	}
	if learningLang == "" {
		learningLang = "en"
	}
	fluentLang := strings.TrimSpace(c.PostForm("fluentLanguage"))

	ctx, cancel := context.WithTimeout(c.Request.Context(), 10*time.Second)
	defer cancel()

	c.Request = c.Request.WithContext(ctx)
	if !h.checkLimit(c, userID, "translation") {
		return
	}
	transcript, err := h.aiService.TranscribeAudio(ctx, audioBytes, header.Filename, contentType, learningLang)
	if err != nil {
		switch {
		case errors.Is(err, client.ErrAudioTooLarge), errors.Is(err, client.ErrAudioTooLong):
			c.JSON(http.StatusRequestEntityTooLarge, dto.ApiResponse{Status: "error", Message: err.Error()})
		case errors.Is(err, client.ErrUnsupportedAudioType), errors.Is(err, client.ErrAudioEmpty), errors.Is(err, client.ErrEmptyTranscript):
			c.JSON(http.StatusBadRequest, dto.ApiResponse{Status: "error", Message: err.Error()})
		case errors.Is(err, client.ErrSTTNotConfigured):
			c.JSON(http.StatusServiceUnavailable, dto.ApiResponse{Status: "error", Message: err.Error()})
		case errors.Is(err, context.DeadlineExceeded) || errors.Is(ctx.Err(), context.DeadlineExceeded):
			c.JSON(http.StatusGatewayTimeout, dto.ApiResponse{Status: "error", Message: "Voice transcription timed out."})
		default:
			c.JSON(http.StatusBadGateway, dto.ApiResponse{Status: "error", Message: "Failed to transcribe audio."})
		}
		return
	}

	evalReq := dto.EvaluateSentenceRequest{
		Words:            filtered,
		Sentence:         transcript,
		LearningLanguage: learningLang,
		FluentLanguage:   fluentLang,
	}
	evalRes, err := h.aiService.EvaluateSentence(ctx, evalReq)
	if err != nil {
		if errors.Is(err, context.DeadlineExceeded) || errors.Is(ctx.Err(), context.DeadlineExceeded) {
			c.JSON(http.StatusGatewayTimeout, dto.ApiResponse{Status: "error", Message: "Voice evaluation timed out."})
			return
		}
		c.JSON(http.StatusInternalServerError, dto.ApiResponse{Status: "error", Message: err.Error()})
		return
	}

	if h.iamClient != nil {
		if err := h.iamClient.IncrementUsage(ctx, userID, "translation", uuid.NewString()); err != nil {
			zap.L().Warn("Voice usage accounting failed", zap.Error(err))
		}
	}

	resp := dto.VoiceEvaluateResponse{
		Transcript:      transcript,
		IsCorrect:       evalRes.IsCorrect,
		Status:          evalRes.Status,
		Feedback:        evalRes.Feedback,
		ImprovedVersion: evalRes.ImprovedVersion,
		MissingWords:    evalRes.MissingWords,
		WordChecks:      evalRes.WordChecks,
	}
	c.JSON(http.StatusOK, dto.ApiResponse{Status: "success", Data: resp})
}

func (h *DictionaryHandler) AnalyzeGrammar(c *gin.Context) {
	var req dto.AnalyzeGrammarRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, dto.ApiResponse{Status: "error", Message: err.Error()})
		return
	}

	ctx, cancel := context.WithTimeout(c.Request.Context(), 15*time.Second)
	defer cancel()

	result, err := h.aiService.AnalyzeGrammar(ctx, req)
	if err != nil {
		if errors.Is(err, context.DeadlineExceeded) || errors.Is(ctx.Err(), context.DeadlineExceeded) {
			c.JSON(http.StatusGatewayTimeout, dto.ApiResponse{
				Status:  "error",
				Message: "Grammar analysis timed out after 15 seconds.",
			})
			return
		}
		c.JSON(http.StatusInternalServerError, dto.ApiResponse{Status: "error", Message: err.Error()})
		return
	}

	c.JSON(http.StatusOK, dto.ApiResponse{Status: "success", Data: result})
}

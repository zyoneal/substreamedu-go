package handler

import (
	"net/http"
	"strings"

	"github.com/gin-gonic/gin"
	"github.com/substreamedu/substreamedu-iam-service/internal/apperror"
	"github.com/substreamedu/substreamedu-iam-service/internal/dto"
	"github.com/substreamedu/substreamedu-iam-service/internal/model"
	"github.com/substreamedu/substreamedu-iam-service/internal/repository"
	"go.uber.org/zap"
)

type AnalyticsHandler struct {
	repo   repository.AnalyticsRepository
	logger *zap.Logger
}

func NewAnalyticsHandler(repo repository.AnalyticsRepository, logger *zap.Logger) *AnalyticsHandler {
	return &AnalyticsHandler{
		repo:   repo,
		logger: logger,
	}
}

type RecordEventRequest struct {
	Event             string                 `json:"event" binding:"required"`
	EventID           string                 `json:"eventId"`
	Properties        map[string]interface{} `json:"properties"`
	AnonymousID       string                 `json:"anonymousId"`
	UserID            string                 `json:"userId"` // Ignored: identity comes strictly from verified JWT
	TimezoneOffsetMin *int                   `json:"timezoneOffsetMin"`
}

var AllowedEvents = map[string]bool{
	"open_player":               true,
	"first_lesson":              true,
	"select_word":               true,
	"save_word":                 true,
	"review_word":               true,
	"signup":                    true,
	"return_d2":                 true,
	"onboarding_hint_shown":     true,
	"onboarding_hint_dismissed": true,
}

// AllowedEventPropertyKeys restricts stored telemetry properties to funnel
// metadata (identifiers, timing, format, outcome) and prevents personal text
// or PII (selected text, sentences, translations, emails, URLs) from being stored.
var AllowedEventPropertyKeys = map[string]bool{
	"source":            true,
	"format":            true,
	"status":            true,
	"method":            true,
	"isSingleWord":      true,
	"hasSubtitles":      true,
	"reason":            true,
	"rating":            true,
	"reviewId":          true,
	"itemId":            true,
	"timezoneOffsetMin": true,
	"localDate":         true,
	"isTest":            true,
	"utm_source":        true,
	"utm_medium":        true,
	"utm_campaign":      true,
	"utm_term":          true,
	"utm_content":       true,
	"ref":               true,
	"pathname":          true,
	"daysSinceSignup":   true,
	"timestamp":         true,
}

func sanitizeEventProperties(raw map[string]interface{}) map[string]interface{} {
	clean := make(map[string]interface{})
	for k, v := range raw {
		if !AllowedEventPropertyKeys[k] || v == nil {
			continue
		}
		if s, ok := v.(string); ok {
			if len(s) > 128 {
				s = s[:128]
			}
			clean[k] = s
			continue
		}
		clean[k] = v
	}
	return clean
}

func extractTZOffsetMin(top *int, props map[string]interface{}) int16 {
	var offset int
	if top != nil {
		offset = *top
	} else if raw, ok := props["timezoneOffsetMin"]; ok {
		switch v := raw.(type) {
		case float64:
			offset = int(v)
		case int:
			offset = v
		}
	}
	if offset < -720 {
		offset = -720
	}
	if offset > 840 {
		offset = 840
	}
	return int16(offset)
}

func deriveDedupKey(eventName string, userID *string, eventID string, props map[string]interface{}) *string {
	if eventName == "signup" && userID != nil && *userID != "" {
		k := "signup:" + *userID
		return &k
	}
	if eventName == "review_word" && userID != nil && *userID != "" {
		if rid, ok := props["reviewId"].(string); ok && strings.TrimSpace(rid) != "" {
			status, ok := props["status"].(string)
			if !ok || status == "" {
				status = "success"
			}
			k := "review:" + *userID + ":" + strings.TrimSpace(rid) + ":" + status
			if len(k) > 128 {
				k = k[:128]
			}
			return &k
		}
	}
	trimmedID := strings.TrimSpace(eventID)
	if trimmedID != "" {
		k := "evt:" + trimmedID
		if len(k) > 128 {
			k = k[:128]
		}
		return &k
	}
	return nil
}

func (h *AnalyticsHandler) RecordEvent(c *gin.Context) {
	if c.Request.ContentLength > 4096 {
		c.AbortWithStatusJSON(http.StatusRequestEntityTooLarge, gin.H{
			"success": false,
			"message": "Request body too large: maximum 4KB allowed",
		})
		return
	}

	var req RecordEventRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		if strings.Contains(strings.ToLower(err.Error()), "too large") {
			c.AbortWithStatusJSON(http.StatusRequestEntityTooLarge, gin.H{
				"success": false,
				"message": "Request body too large: maximum 4KB allowed",
			})
			return
		}
		respondError(c, apperror.BadRequest("Invalid event payload: event name is required"))
		return
	}

	eventName := strings.TrimSpace(req.Event)
	if eventName == "" {
		respondError(c, apperror.BadRequest("Event name cannot be empty"))
		return
	}

	if !AllowedEvents[eventName] {
		c.AbortWithStatusJSON(http.StatusBadRequest, gin.H{
			"success": false,
			"message": "Invalid event: must be one of [open_player, select_word, save_word, review_word, signup, return_d2, onboarding_hint_shown, onboarding_hint_dismissed, first_lesson]",
		})
		return
	}

	// Zero-Trust: userID is derived strictly from verified JWT context, never from req.UserID.
	var userID *string
	if uid, exists := c.Get("userID"); exists {
		if uidStr, ok := uid.(string); ok && uidStr != "" {
			userID = &uidStr
		}
	}

	var anonID *string
	if trimmed := strings.TrimSpace(req.AnonymousID); trimmed != "" {
		if len(trimmed) > 64 {
			trimmed = trimmed[:64]
		}
		anonID = &trimmed
	}

	cleanProps := sanitizeEventProperties(req.Properties)
	if eventName == "first_lesson" {
		format, hasFormat := cleanProps["format"].(string)
		status, hasStatus := cleanProps["status"].(string)
		if !hasFormat || !hasStatus || (format != "promo" && format != "phrase") ||
			(status != "exposure" && status != "translation" && status != "visit") {
			respondError(c, apperror.BadRequest("Invalid first lesson format or status"))
			return
		}
	}
	tzOffset := extractTZOffsetMin(req.TimezoneOffsetMin, cleanProps)
	dedupKey := deriveDedupKey(eventName, userID, req.EventID, cleanProps)
	isTest, ok := cleanProps["isTest"].(bool)
	if !ok {
		isTest = false
	}

	input := model.RecordEventInput{
		EventName:   eventName,
		UserID:      userID,
		AnonymousID: anonID,
		DedupKey:    dedupKey,
		TZOffsetMin: tzOffset,
		IsTest:      isTest,
		Properties:  cleanProps,
	}

	if err := h.repo.RecordEvent(c.Request.Context(), input); err != nil {
		h.logger.Error("Failed to record analytics event",
			zap.String("event", eventName),
			zap.Error(err),
		)
		c.JSON(http.StatusInternalServerError, dto.Error[any]("Failed to record event"))
		return
	}

	c.JSON(http.StatusOK, gin.H{"success": true})
}

func (h *AnalyticsHandler) GetAnalytics(c *gin.Context) {
	summary, err := h.repo.GetAnalyticsSummary(c.Request.Context(), model.AnalyticsQueryOptions{})
	if err != nil {
		h.logger.Error("Failed to fetch analytics summary", zap.Error(err))
		respondError(c, err)
		return
	}

	c.JSON(http.StatusOK, dto.Success(summary))
}

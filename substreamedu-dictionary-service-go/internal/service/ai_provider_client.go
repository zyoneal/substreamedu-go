package service

import (
	"bytes"
	"context"
	"fmt"
	"io"
	"net/http"
	"strings"
	"sync"
	"time"

	json "github.com/goccy/go-json"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/dto"
	"go.uber.org/zap"
)

const (
	deepseekChatModel = "deepseek-chat"
	groqChatModel     = "openai/gpt-oss-20b"
	geminiChatModel   = "gemini-3.1-flash-lite"
)

type llmTelemetryContextKey struct{}

type llmCallRecord struct {
	Provider         string
	Model            string
	PromptTokens     int
	CompletionTokens int
	LatencyMs        int64
	Success          bool
}

type llmTelemetrySummary struct {
	ProviderUsed     string
	ModelUsed        string
	Attempts         []string
	FallbackCount    int
	PromptTokens     int
	CompletionTokens int
}

type llmTelemetrySink struct {
	calls []llmCallRecord
	mu    sync.Mutex
}

func withLLMTelemetry(ctx context.Context) (context.Context, *llmTelemetrySink) {
	sink := &llmTelemetrySink{}
	return context.WithValue(ctx, llmTelemetryContextKey{}, sink), sink
}

func (s *llmTelemetrySink) Record(rec llmCallRecord) {
	if s == nil {
		return
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	s.calls = append(s.calls, rec)
}

func (s *llmTelemetrySink) Summary() llmTelemetrySummary {
	if s == nil {
		return llmTelemetrySummary{}
	}
	s.mu.Lock()
	defer s.mu.Unlock()

	var summary llmTelemetrySummary
	failedAttempts := 0
	for _, c := range s.calls {
		status := "error"
		if c.Success {
			status = "ok"
			summary.ProviderUsed = c.Provider
			summary.ModelUsed = c.Model
		} else {
			failedAttempts++
		}
		summary.PromptTokens += c.PromptTokens
		summary.CompletionTokens += c.CompletionTokens
		summary.Attempts = append(summary.Attempts, fmt.Sprintf("%s:%s", c.Provider, status))
	}
	summary.FallbackCount = failedAttempts
	return summary
}

type providerCallResult struct {
	content          string
	promptTokens     int
	completionTokens int
}

func recordLLMCall(ctx context.Context, rec llmCallRecord) {
	status := "error"
	if rec.Success {
		status = "ok"
	}
	LLMRequestsTotal.WithLabelValues(rec.Provider, rec.Model, status).Inc()
	LLMLatencySeconds.WithLabelValues(rec.Provider, rec.Model).Observe(float64(rec.LatencyMs) / 1000.0)
	if rec.PromptTokens > 0 {
		LLMTokensTotal.WithLabelValues(rec.Provider, rec.Model, "prompt").Add(float64(rec.PromptTokens))
	}
	if rec.CompletionTokens > 0 {
		LLMTokensTotal.WithLabelValues(rec.Provider, rec.Model, "completion").Add(float64(rec.CompletionTokens))
	}
	if sink, ok := ctx.Value(llmTelemetryContextKey{}).(*llmTelemetrySink); ok && sink != nil {
		sink.Record(rec)
	}
}

func (s *AIService) callWithFallbackMeta(ctx context.Context, dsReq dto.DeepSeekRequest) (string, llmTelemetrySummary, error) {
	telemetryCtx, sink := withLLMTelemetry(ctx)
	resp, err := s.callWithFallback(telemetryCtx, dsReq)
	return resp, sink.Summary(), err
}

func (s *AIService) callWithFallback(ctx context.Context, dsReq dto.DeepSeekRequest) (string, error) {
	var errs []string
	lastFailedProvider := ""

	// 1. Try DeepSeek (Primary: deepseek-chat)
	if s.deepseekKey != "" {
		dsReqCopy := dsReq
		dsReqCopy.Model = deepseekChatModel
		resp, err := s.callDeepSeek(ctx, dsReqCopy)
		if err == nil && strings.TrimSpace(resp) != "" {
			return resp, nil
		}
		lastFailedProvider = "deepseek"
		if err != nil {
			s.logger.Warn("DeepSeek call failed in callWithFallback, trying Gemini fallback", zap.Error(err))
			errs = append(errs, fmt.Sprintf("DeepSeek: %v", err))
		}
	} else {
		errs = append(errs, "DeepSeek: not configured")
	}

	// Try the native Gemini provider before Groq. A provider permission
	// failure must not consume time reserved for a working fallback.
	if ctx.Err() != nil {
		return "", ctx.Err()
	}
	if s.geminiKey != "" {
		if lastFailedProvider != "" {
			LLMFallbackTotal.WithLabelValues(lastFailedProvider, "gemini").Inc()
		}
		resp, err := s.callGemini(ctx, dsReq)
		if err == nil && strings.TrimSpace(resp) != "" {
			return resp, nil
		}
		lastFailedProvider = "gemini"
		if err != nil {
			errs = append(errs, fmt.Sprintf("Gemini: %v", err))
		}
	}
	if ctx.Err() != nil {
		return "", ctx.Err()
	}
	if s.groqKey != "" {
		if lastFailedProvider != "" {
			LLMFallbackTotal.WithLabelValues(lastFailedProvider, "groq").Inc()
		}
		resp, err := s.callGroq(ctx, dsReq)
		if err == nil && strings.TrimSpace(resp) != "" {
			return resp, nil
		}
		if err != nil {
			errs = append(errs, fmt.Sprintf("Groq: %v", err))
		}
	}
	if len(errs) == 0 {
		return "", fmt.Errorf("all AI providers returned empty responses")
	}

	return "", fmt.Errorf("all AI providers failed: %s", strings.Join(errs, " | "))
}

func (s *AIService) callDeepSeek(ctx context.Context, dsReq dto.DeepSeekRequest) (string, error) {
	if s.deepseekKey == "" {
		return "", fmt.Errorf("DeepSeek API key is not configured")
	}

	model := dsReq.Model
	if model == "" {
		model = deepseekChatModel
		dsReq.Model = model
	}

	logger := s.getLogger(ctx)
	start := time.Now()

	result, err := s.breaker.Execute(func() (interface{}, error) {
		jsonData, err := json.Marshal(dsReq)
		if err != nil {
			return nil, err
		}

		req, err := http.NewRequestWithContext(ctx, "POST", s.deepseekURL+"/chat/completions", bytes.NewBuffer(jsonData))
		if err != nil {
			return nil, err
		}

		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("Authorization", "Bearer "+s.deepseekKey)

		logger.Debug("Calling DeepSeek API", zap.String("model", dsReq.Model))

		resp, err := s.httpClient.Do(req)
		if err != nil {
			return nil, err
		}
		defer resp.Body.Close()

		if resp.StatusCode != http.StatusOK {
			body, _ := io.ReadAll(resp.Body)
			return nil, fmt.Errorf("DeepSeek API returned status %d: %s", resp.StatusCode, string(body))
		}

		var dsResp dto.DeepSeekResponse
		if err := json.NewDecoder(resp.Body).Decode(&dsResp); err != nil {
			return nil, err
		}

		if len(dsResp.Choices) > 0 {
			out := providerCallResult{content: dsResp.Choices[0].Message.Content}
			if dsResp.Usage != nil {
				out.promptTokens = dsResp.Usage.PromptTokens
				out.completionTokens = dsResp.Usage.CompletionTokens
			}
			return out, nil
		}

		return nil, fmt.Errorf("DeepSeek returned an empty response")
	})

	latMs := time.Since(start).Milliseconds()
	if err != nil {
		recordLLMCall(ctx, llmCallRecord{Provider: "deepseek", Model: model, LatencyMs: latMs, Success: false})
		logger.Error("DeepSeek API Call Failed", zap.Error(err))
		return "", err
	}

	callRes, ok := result.(providerCallResult)
	if !ok {
		return "", fmt.Errorf("unexpected deepseek provider result type")
	}
	recordLLMCall(ctx, llmCallRecord{
		Provider:         "deepseek",
		Model:            model,
		PromptTokens:     callRes.promptTokens,
		CompletionTokens: callRes.completionTokens,
		LatencyMs:        latMs,
		Success:          true,
	})
	return callRes.content, nil
}

func (s *AIService) callGroq(ctx context.Context, dsReq dto.DeepSeekRequest) (string, error) {
	if s.groqKey == "" {
		return "", fmt.Errorf("Groq API key is not configured")
	}

	logger := s.getLogger(ctx)
	start := time.Now()

	result, err := s.groqBreaker.Execute(func() (interface{}, error) {
		dsReq.Model = groqChatModel
		// Leave room for internal reasoning even for short classification calls.
		dsReq.MaxTokens += 512
		jsonData, err := json.Marshal(struct {
			dto.DeepSeekRequest
			ReasoningEffort string `json:"reasoning_effort"`
		}{dsReq, "low"})
		if err != nil {
			return nil, err
		}

		req, err := http.NewRequestWithContext(ctx, "POST", s.groqURL+"/chat/completions", bytes.NewBuffer(jsonData))
		if err != nil {
			return nil, err
		}

		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("Authorization", "Bearer "+s.groqKey)

		logger.Debug("Calling Groq API", zap.String("model", dsReq.Model))

		resp, err := s.httpClient.Do(req)
		if err != nil {
			return nil, err
		}
		defer resp.Body.Close()

		if resp.StatusCode != http.StatusOK {
			return nil, fmt.Errorf("groq API returned status %d", resp.StatusCode)
		}

		var dsResp dto.DeepSeekResponse
		if err := json.NewDecoder(resp.Body).Decode(&dsResp); err != nil {
			return nil, err
		}

		if len(dsResp.Choices) > 0 {
			out := providerCallResult{content: dsResp.Choices[0].Message.Content}
			if dsResp.Usage != nil {
				out.promptTokens = dsResp.Usage.PromptTokens
				out.completionTokens = dsResp.Usage.CompletionTokens
			}
			return out, nil
		}

		return nil, fmt.Errorf("groq returned an empty response")
	})

	latMs := time.Since(start).Milliseconds()
	if err != nil {
		recordLLMCall(ctx, llmCallRecord{Provider: "groq", Model: groqChatModel, LatencyMs: latMs, Success: false})
		logger.Error("Groq API Call Failed", zap.Error(err))
		return "", err
	}

	callRes, ok := result.(providerCallResult)
	if !ok {
		return "", fmt.Errorf("unexpected groq provider result type")
	}
	recordLLMCall(ctx, llmCallRecord{
		Provider:         "groq",
		Model:            groqChatModel,
		PromptTokens:     callRes.promptTokens,
		CompletionTokens: callRes.completionTokens,
		LatencyMs:        latMs,
		Success:          true,
	})
	return callRes.content, nil
}

func (s *AIService) callGemini(ctx context.Context, dsReq dto.DeepSeekRequest) (string, error) {
	if s.geminiKey == "" {
		return "", fmt.Errorf("Gemini API key is not configured")
	}

	logger := s.getLogger(ctx)
	start := time.Now()

	result, err := s.geminiBreaker.Execute(func() (interface{}, error) {
		var systemPrompt string
		var userPrompt string
		for _, msg := range dsReq.Messages {
			if msg.Role == "system" {
				systemPrompt = msg.Content
			} else if msg.Role == "user" {
				userPrompt = msg.Content
			}
		}

		generationConfig := map[string]interface{}{
			"temperature":     dsReq.Temperature,
			"maxOutputTokens": dsReq.MaxTokens,
		}

		combinedText := strings.ToLower(userPrompt + " " + systemPrompt)
		if strings.Contains(combinedText, "json") || strings.Contains(combinedText, "output schema") {
			generationConfig["responseMimeType"] = "application/json"
		}

		payload := map[string]interface{}{
			"contents": []map[string]interface{}{
				{
					"parts": []map[string]interface{}{
						{
							"text": userPrompt,
						},
					},
				},
			},
			"generationConfig": generationConfig,
		}

		if systemPrompt != "" {
			payload["system_instruction"] = map[string]interface{}{
				"parts": []map[string]interface{}{
					{
						"text": systemPrompt,
					},
				},
			}
		}

		jsonData, err := json.Marshal(payload)
		if err != nil {
			return nil, err
		}

		url := s.geminiURL + "/models/" + geminiChatModel + ":generateContent"

		req, err := http.NewRequestWithContext(ctx, "POST", url, bytes.NewBuffer(jsonData))
		if err != nil {
			return nil, err
		}

		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("x-goog-api-key", s.geminiKey)

		logger.Debug("Calling Native Gemini API", zap.String("model", geminiChatModel))

		resp, err := s.httpClient.Do(req)
		if err != nil {
			return nil, err
		}
		defer resp.Body.Close()

		if resp.StatusCode != http.StatusOK {
			return nil, fmt.Errorf("gemini API returned status %d", resp.StatusCode)
		}
		var geminiResp struct {
			Candidates []struct {
				Content struct {
					Parts []struct {
						Text    string `json:"text"`
						Thought bool   `json:"thought"`
					} `json:"parts"`
				} `json:"content"`
			} `json:"candidates"`
			UsageMetadata *struct {
				PromptTokenCount     int `json:"promptTokenCount"`
				CandidatesTokenCount int `json:"candidatesTokenCount"`
			} `json:"usageMetadata,omitempty"`
		}
		if err := json.NewDecoder(resp.Body).Decode(&geminiResp); err != nil {
			return nil, err
		}
		if len(geminiResp.Candidates) > 0 {
			var text strings.Builder
			for _, part := range geminiResp.Candidates[0].Content.Parts {
				if !part.Thought {
					text.WriteString(part.Text)
				}
			}
			if text.Len() > 0 {
				out := providerCallResult{content: text.String()}
				if geminiResp.UsageMetadata != nil {
					out.promptTokens = geminiResp.UsageMetadata.PromptTokenCount
					out.completionTokens = geminiResp.UsageMetadata.CandidatesTokenCount
				}
				return out, nil
			}
		}

		return nil, fmt.Errorf("gemini returned an empty or malformed candidate response")
	})

	latMs := time.Since(start).Milliseconds()
	if err != nil {
		recordLLMCall(ctx, llmCallRecord{Provider: "gemini", Model: geminiChatModel, LatencyMs: latMs, Success: false})
		logger.Error("Gemini API Call Failed", zap.Error(err))
		return "", err
	}

	callRes, ok := result.(providerCallResult)
	if !ok {
		return "", fmt.Errorf("unexpected gemini provider result type")
	}
	recordLLMCall(ctx, llmCallRecord{
		Provider:         "gemini",
		Model:            geminiChatModel,
		PromptTokens:     callRes.promptTokens,
		CompletionTokens: callRes.completionTokens,
		LatencyMs:        latMs,
		Success:          true,
	})
	return callRes.content, nil
}

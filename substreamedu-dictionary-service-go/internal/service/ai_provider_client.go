package service

import (
	"bytes"
	"context"
	"fmt"
	"io"
	"net/http"
	"strings"

	json "github.com/goccy/go-json"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/dto"
	"go.uber.org/zap"
)

const (
	groqChatModel   = "openai/gpt-oss-20b"
	geminiChatModel = "gemini-3.1-flash-lite"
)

func (s *AIService) callWithFallback(ctx context.Context, dsReq dto.DeepSeekRequest) (string, error) {
	var errs []string

	// 1. Try DeepSeek (Primary: deepseek-chat)
	if s.deepseekKey != "" {
		dsReqCopy := dsReq
		dsReqCopy.Model = "deepseek-chat"
		resp, err := s.callDeepSeek(ctx, dsReqCopy)
		if err == nil && strings.TrimSpace(resp) != "" {
			return resp, nil
		}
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
		resp, err := s.callGemini(ctx, dsReq)
		if err == nil && strings.TrimSpace(resp) != "" {
			return resp, nil
		}
		if err != nil {
			errs = append(errs, fmt.Sprintf("Gemini: %v", err))
		}
	}
	if ctx.Err() != nil {
		return "", ctx.Err()
	}
	if s.groqKey != "" {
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

	logger := s.getLogger(ctx)

	result, err := s.breaker.Execute(func() (interface{}, error) {
		jsonData, err := json.Marshal(dsReq)
		if err != nil {
			return "", err
		}

		req, err := http.NewRequestWithContext(ctx, "POST", s.deepseekURL+"/chat/completions", bytes.NewBuffer(jsonData))
		if err != nil {
			return "", err
		}

		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("Authorization", "Bearer "+s.deepseekKey)

		logger.Debug("Calling DeepSeek API", zap.String("model", dsReq.Model))

		resp, err := s.httpClient.Do(req)
		if err != nil {
			return "", err
		}
		defer resp.Body.Close()

		if resp.StatusCode != http.StatusOK {
			body, _ := io.ReadAll(resp.Body)
			return "", fmt.Errorf("DeepSeek API returned status %d: %s", resp.StatusCode, string(body))
		}

		var dsResp dto.DeepSeekResponse
		if err := json.NewDecoder(resp.Body).Decode(&dsResp); err != nil {
			return "", err
		}

		if len(dsResp.Choices) > 0 {
			return dsResp.Choices[0].Message.Content, nil
		}

		return "", fmt.Errorf("DeepSeek returned an empty response")
	})

	if err != nil {
		logger.Error("DeepSeek API Call Failed", zap.Error(err))
		return "", err
	}

	return result.(string), nil
}

func (s *AIService) callGroq(ctx context.Context, dsReq dto.DeepSeekRequest) (string, error) {
	if s.groqKey == "" {
		return "", fmt.Errorf("Groq API key is not configured")
	}

	logger := s.getLogger(ctx)

	result, err := s.groqBreaker.Execute(func() (interface{}, error) {
		dsReq.Model = groqChatModel
		// Leave room for internal reasoning even for short classification calls.
		dsReq.MaxTokens += 512
		jsonData, err := json.Marshal(struct {
			dto.DeepSeekRequest
			ReasoningEffort string `json:"reasoning_effort"`
		}{dsReq, "low"})
		if err != nil {
			return "", err
		}

		req, err := http.NewRequestWithContext(ctx, "POST", s.groqURL+"/chat/completions", bytes.NewBuffer(jsonData))
		if err != nil {
			return "", err
		}

		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("Authorization", "Bearer "+s.groqKey)

		logger.Debug("Calling Groq API", zap.String("model", dsReq.Model))

		resp, err := s.httpClient.Do(req)
		if err != nil {
			return "", err
		}
		defer resp.Body.Close()

		if resp.StatusCode != http.StatusOK {
			return "", fmt.Errorf("Groq API returned status %d", resp.StatusCode)
		}

		var dsResp dto.DeepSeekResponse
		if err := json.NewDecoder(resp.Body).Decode(&dsResp); err != nil {
			return "", err
		}

		if len(dsResp.Choices) > 0 {
			return dsResp.Choices[0].Message.Content, nil
		}

		return "", fmt.Errorf("Groq returned an empty response")
	})

	if err != nil {
		logger.Error("Groq API Call Failed", zap.Error(err))
		return "", err
	}

	return result.(string), nil
}

func (s *AIService) callGemini(ctx context.Context, dsReq dto.DeepSeekRequest) (string, error) {
	if s.geminiKey == "" {
		return "", fmt.Errorf("Gemini API key is not configured")
	}

	logger := s.getLogger(ctx)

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
			return "", err
		}

		url := s.geminiURL + "/models/" + geminiChatModel + ":generateContent"

		req, err := http.NewRequestWithContext(ctx, "POST", url, bytes.NewBuffer(jsonData))
		if err != nil {
			return "", err
		}

		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("x-goog-api-key", s.geminiKey)

		logger.Debug("Calling Native Gemini API", zap.String("model", geminiChatModel))

		resp, err := s.httpClient.Do(req)
		if err != nil {
			return "", err
		}
		defer resp.Body.Close()

		if resp.StatusCode != http.StatusOK {
			return "", fmt.Errorf("Gemini API returned status %d", resp.StatusCode)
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
		}
		if err := json.NewDecoder(resp.Body).Decode(&geminiResp); err != nil {
			return "", err
		}
		if len(geminiResp.Candidates) > 0 {
			var text strings.Builder
			for _, part := range geminiResp.Candidates[0].Content.Parts {
				if !part.Thought {
					text.WriteString(part.Text)
				}
			}
			if text.Len() > 0 {
				return text.String(), nil
			}
		}

		return "", fmt.Errorf("Gemini returned an empty or malformed candidate response")
	})

	if err != nil {
		logger.Error("Gemini API Call Failed", zap.Error(err))
		return "", err
	}

	return result.(string), nil
}

package service

import (
	"context"
	"encoding/json"
	"regexp"
	"strings"
	"time"

	"github.com/substreamedu/substreamedu-dictionary-service/internal/dto"
)

// A search brief is private to the model and this service. Only provider URLs
// may be sent to the reader or stored on a card.
type visualPlan struct {
	Confidence *float64 `json:"confidence"`
	Query      string   `json:"query"`
	Fallback   string   `json:"fallback_query"`
	Type       string   `json:"type"`
	Required   []string `json:"required_concepts"`
	Exclude    []string `json:"exclude"`
}

var searchWords = regexp.MustCompile("^[a-z]+(?:[ -][a-z]+){0,4}$")

func cleanQuery(q string) string {
	q = strings.Join(strings.Fields(strings.ToLower(q)), " ")
	if len(q) > 80 || !searchWords.MatchString(q) {
		return ""
	}
	return q
}

func parsePlan(raw json.RawMessage, legacy string) visualPlan {
	plan := visualPlan{Type: "photo"}
	// Missing means an older response. An explicit null always opts out.
	if len(raw) == 0 {
		plan.Query = legacy
	} else if json.Unmarshal(raw, &plan) != nil {
		return visualPlan{}
	}
	if plan.Confidence != nil && (*plan.Confidence < 0.7 || *plan.Confidence > 1) {
		return visualPlan{}
	}
	switch plan.Type {
	case "photo", "illustration", "vector":
	default:
		return visualPlan{}
	}
	plan.Query = cleanQuery(plan.Query)
	plan.Fallback = cleanQuery(plan.Fallback)
	return plan
}

// DecodeTranslation reads model output once. Invalid optional senses never
// invalidate the original translation or let the model supply an image URL.
func (s *NounProjectService) DecodeTranslation(ctx context.Context, raw string) (dto.TranslationProdResponse, error) {
	var input struct {
		dto.TranslationProdResponse
		Visual json.RawMessage `json:"visual"`
		Senses json.RawMessage `json:"senses"`
	}
	if err := json.Unmarshal([]byte(raw), &input); err != nil {
		return dto.TranslationProdResponse{}, err
	}
	response := input.TranslationProdResponse
	response.ImageUrl = ""
	primary := parsePlan(input.Visual, response.VisualKeyword)
	response.VisualKeyword = primary.Query
	plans := []visualPlan{primary}
	seen := map[string]bool{strings.ToLower(strings.TrimSpace(response.Translation)): true}
	var senses []json.RawMessage
	if json.Unmarshal(input.Senses, &senses) == nil && senses != nil {
		response.OtherMeanings = []string{}
	}
	for _, rawSense := range senses {
		var sense struct {
			Text       string          `json:"text"`
			Definition string          `json:"definition"`
			Visual     json.RawMessage `json:"visual"`
		}
		if json.Unmarshal(rawSense, &sense) != nil {
			continue
		}
		text, def := strings.TrimSpace(sense.Text), strings.TrimSpace(sense.Definition)
		key := strings.ToLower(text)
		if text == "" || def == "" || seen[key] {
			continue
		}
		seen[key] = true
		response.OtherMeanings = append(response.OtherMeanings, text)
		response.Senses = append(response.Senses, dto.TranslationSense{Text: text, Definition: def})
		plans = append(plans, parsePlan(sense.Visual, ""))
		if len(response.Senses) == 2 {
			break
		}
	}
	if s != nil {
		s.enrich(ctx, plans, &response)
	}
	return response, nil
}

// All senses share one deadline, including fallback searches.
func (s *NounProjectService) enrich(ctx context.Context, plans []visualPlan, response *dto.TranslationProdResponse) {
	ctx, cancel := context.WithTimeout(ctx, 1800*time.Millisecond)
	defer cancel()
	// A cache driver may finish its network read after cancellation. Workers
	// only publish results and never hold a reference to the response.
	type picture struct {
		url   string
		index int
	}
	results := make(chan picture, len(plans))
	pending := 0
	for i, plan := range plans {
		if plan.Query == "" {
			continue
		}
		pending++
		go func() {
			img, err := s.resolve(ctx, plan)
			if err != nil {
				img = ""
			}
			results <- picture{url: img, index: i}
		}()
	}
	for range pending {
		select {
		case <-ctx.Done():
			return
		case result := <-results:
			if ctx.Err() != nil {
				return
			}
			if result.index == 0 {
				response.ImageUrl = result.url
			} else {
				response.Senses[result.index-1].ImageURL = result.url
			}
		}
	}
}

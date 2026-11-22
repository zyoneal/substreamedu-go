package service

import (
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/dto"
)

func TestAIService_GenerateAlgorithmicLessonPlan(t *testing.T) {
	s := &AIService{}

	t.Run("with subtitles extracted cues", func(t *testing.T) {
		req := dto.GenerateLessonRequest{
			Title:       "Inception Scene Analysis",
			TargetLevel: "B2",
			Subtitles: []dto.SubtitleCueDTO{
				{Text: "We need to go deeper into the subconscious mind.", Start: 12.5, End: 15.0},
				{Text: "An idea is like a resilient parasite.", Start: 16.0, End: 19.5},
			},
		}

		plan := s.generateAlgorithmicLessonPlan(req)
		assert.NotNil(t, plan)
		assert.Equal(t, "Inception Scene Analysis", plan.Title)
		assert.Equal(t, "B2", plan.Level)
		assert.NotEmpty(t, plan.Vocabulary)
		assert.NotEmpty(t, plan.ComprehensionQuestions)
		assert.NotEmpty(t, plan.SpeakingPrompts)
		assert.NotEmpty(t, plan.GrammarFocus)
	})

	t.Run("with empty subtitles defaults", func(t *testing.T) {
		req := dto.GenerateLessonRequest{
			Title:       "",
			TargetLevel: "",
			Subtitles:   nil,
		}

		plan := s.generateAlgorithmicLessonPlan(req)
		assert.NotNil(t, plan)
		assert.Equal(t, "Video English Immersion Lesson", plan.Title)
		assert.Equal(t, "B1", plan.Level)
		assert.Len(t, plan.Vocabulary, 3)
	})

	t.Run("sanitizes blob URLs and file extensions from lesson title across all sections", func(t *testing.T) {
		req := dto.GenerateLessonRequest{
			Title:       "blob:https://substreamedu.com/d8ce3d92-d6fc-49bd-ba3c-6ccd81f7c123",
			TargetLevel: "A2",
			Subtitles: []dto.SubtitleCueDTO{
				{Text: "This is a story of boy meets girl.", Start: 65.0, End: 68.0},
				{Text: "The boy, Tom Hansen of Margate, New Jersey, grew up believing that he'd never truly be happy until the day he met his soulmate.", Start: 73.0, End: 80.0},
				{Text: "You should have told me earlier about the architecture project.", Start: 420.0, End: 425.0},
				{Text: "If we had waited a little longer, everything would have changed.", Start: 1200.0, End: 1205.0},
			},
		}

		plan := s.generateAlgorithmicLessonPlan(req)
		assert.NotNil(t, plan)
		assert.NotContains(t, plan.Title, "blob:")
		assert.NotContains(t, plan.Summary, "blob:")
		assert.NotContains(t, plan.HomeworkIdea, "blob:")
		for _, q := range plan.ComprehensionQuestions {
			assert.NotContains(t, q.Question, "blob:")
		}
		for _, sp := range plan.SpeakingPrompts {
			assert.NotContains(t, sp, "blob:")
		}
	})

	t.Run("filters out mid-sentence proper nouns and generic placeholder definitions", func(t *testing.T) {
		req := dto.GenerateLessonRequest{
			Title:       "500.Days.of.Summer.2009.1080p.BluRay.srt",
			TargetLevel: "A2",
			Subtitles: []dto.SubtitleCueDTO{
				{Text: "This is a story of boy meets girl.", Start: 65.0, End: 68.0},
				{Text: "The boy, Tom Hansen of Margate, New Jersey, grew up believing that he'd never truly be happy until the day he met his soulmate.", Start: 73.0, End: 80.0},
			},
		}

		plan := s.generateAlgorithmicLessonPlan(req)
		assert.Equal(t, "500 Days of Summer 2009", plan.Title)

		words := make(map[string]bool)
		for _, v := range plan.Vocabulary {
			words[v.Word] = true
			assert.NotContains(t, v.Definition, "Key contextual term observed in video segment")
			assert.NotEmpty(t, v.Definition)
		}
		assert.False(t, words["hansen"], "proper noun Hansen must be excluded")
		assert.False(t, words["margate"], "proper noun Margate must be excluded")
		assert.False(t, words["jersey"], "proper noun Jersey must be excluded")
		assert.False(t, words["story"], "trivial stopword story must be excluded")
		assert.False(t, words["meets"], "trivial stopword meets must be excluded")
	})

	t.Run("extracts authentic grammar example and gap-fill from video subtitles", func(t *testing.T) {
		req := dto.GenerateLessonRequest{
			Title:       "The Social Network",
			TargetLevel: "B2",
			Subtitles: []dto.SubtitleCueDTO{
				{Text: "You should have respected the agreement before launching the platform.", Start: 180.0, End: 185.0},
				{Text: "Even though the servers were overloaded, the network stayed online.", Start: 640.0, End: 646.0},
			},
		}

		plan := s.generateAlgorithmicLessonPlan(req)
		assert.NotEmpty(t, plan.GrammarFocus)
		gf := plan.GrammarFocus[0]
		assert.NotEqual(t, "Authentic dialogue extracted from video playback.", gf.ExampleFromVideo)
		assert.Contains(t, gf.ExerciseGapFill, "___")
		assert.NotEmpty(t, gf.ExerciseAnswer)
	})
}

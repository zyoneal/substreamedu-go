package service

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/dto"
	"go.uber.org/zap"
)

func assertAllTranscriptQuotesGrounded(t *testing.T, plan *dto.LessonPlan, subtitles []dto.SubtitleCueDTO) {
	t.Helper()
	for _, v := range plan.Vocabulary {
		require.Equal(t, dto.LessonSourceTranscriptQuote, v.SourceType, "vocab %q must be grounded", v.Word)
		require.NotNil(t, v.CueRef, "vocab %q must have cue_ref", v.Word)
		require.GreaterOrEqual(t, v.CueRef.CueIndex, 0)
		require.Less(t, v.CueRef.CueIndex, len(subtitles))
		assert.Equal(t, subtitles[v.CueRef.CueIndex].Start, v.TimestampSec)
		assert.True(t, cueMatchesPhrase(subtitles[v.CueRef.CueIndex].Text, v.Word), "word %q must match cue %q", v.Word, subtitles[v.CueRef.CueIndex].Text)
	}
	for _, g := range plan.GrammarFocus {
		if g.SourceType == dto.LessonSourceTranscriptQuote {
			require.NotNil(t, g.CueRef)
			require.GreaterOrEqual(t, g.CueRef.CueIndex, 0)
			require.Less(t, g.CueRef.CueIndex, len(subtitles))
			assert.Equal(t, subtitles[g.CueRef.CueIndex].Text, g.ExampleFromVideo)
		} else {
			assert.Equal(t, dto.LessonSourceTeachingExample, g.SourceType)
			assert.Nil(t, g.CueRef)
		}
	}
	for _, q := range plan.ComprehensionQuestions {
		if q.SourceType == dto.LessonSourceTranscriptQuote {
			require.NotNil(t, q.CueRef)
			require.GreaterOrEqual(t, q.CueRef.CueIndex, 0)
			require.Less(t, q.CueRef.CueIndex, len(subtitles))
		}
	}
}

func TestAIService_GenerateAlgorithmicLessonPlan(t *testing.T) {
	s := &AIService{}

	t.Run("with subtitles extracted cues are grounded with cue_ref", func(t *testing.T) {
		subs := []dto.SubtitleCueDTO{
			{Text: "We need to go deeper into the subconscious mind.", Start: 12.5, End: 15.0},
			{Text: "An idea is like a resilient parasite.", Start: 16.0, End: 19.5},
		}
		req := dto.GenerateLessonRequest{
			Title:       "Inception Scene Analysis",
			TargetLevel: "B2",
			Subtitles:   subs,
		}

		plan := s.generateAlgorithmicLessonPlan(req)
		require.NotNil(t, plan)
		assert.Equal(t, "Inception Scene Analysis", plan.Title)
		assert.Equal(t, "B2", plan.Level)
		assert.NotEmpty(t, plan.Vocabulary)
		assert.NotEmpty(t, plan.ComprehensionQuestions)
		assert.NotEmpty(t, plan.SpeakingPrompts)
		assert.NotEmpty(t, plan.GrammarFocus)
		require.NotNil(t, plan.DraftStatus)
		assert.False(t, plan.DraftStatus.IsPartial)
		assertAllTranscriptQuotesGrounded(t, plan, subs)
	})

	t.Run("empty subtitles return explicit partial draft with zero fabricated quotes or timestamps", func(t *testing.T) {
		req := dto.GenerateLessonRequest{
			Title:       "",
			TargetLevel: "",
			Subtitles:   nil,
		}

		plan := s.generateAlgorithmicLessonPlan(req)
		require.NotNil(t, plan)
		assert.Equal(t, "Video English Immersion Lesson", plan.Title)
		assert.Equal(t, "B1", plan.Level)
		assert.Empty(t, plan.Vocabulary, "must never fabricate perspective/clarification/nuance")
		assert.Empty(t, plan.GrammarFocus, "must never fabricate generic grammar example")
		assert.Empty(t, plan.ComprehensionQuestions, "must never fabricate generic question")
		require.NotNil(t, plan.DraftStatus)
		assert.True(t, plan.DraftStatus.IsPartial)
		assert.ElementsMatch(t, []string{"vocabulary", "comprehension_questions", "grammar_focus"}, plan.DraftStatus.IncompleteSections)
		assert.NotEmpty(t, plan.DraftStatus.SuggestedAction)
	})

	t.Run("very short subtitles return partial draft without fabricated items", func(t *testing.T) {
		subs := []dto.SubtitleCueDTO{
			{Text: "Hi!", Start: 1.0, End: 2.0},
			{Text: "OK.", Start: 3.0, End: 4.0},
			{Text: "Bye!", Start: 5.0, End: 6.0},
		}
		plan := s.generateAlgorithmicLessonPlan(dto.GenerateLessonRequest{
			Title:       "Short Greeting",
			TargetLevel: "A2",
			Subtitles:   subs,
		})
		require.NotNil(t, plan)
		assert.Empty(t, plan.Vocabulary)
		assert.Empty(t, plan.GrammarFocus)
		assert.Empty(t, plan.ComprehensionQuestions)
		require.NotNil(t, plan.DraftStatus)
		assert.True(t, plan.DraftStatus.IsPartial)
		assertAllTranscriptQuotesGrounded(t, plan, subs)
	})

	t.Run("repetitive subtitles deduplicate cues and produce grounded items only", func(t *testing.T) {
		subs := make([]dto.SubtitleCueDTO, 0, 12)
		for i := 0; i < 12; i++ {
			subs = append(subs, dto.SubtitleCueDTO{
				Text:  "We should have respected the agreement before leaving.",
				Start: float64(i * 5),
				End:   float64(i*5 + 4),
			})
		}
		plan := s.generateAlgorithmicLessonPlan(dto.GenerateLessonRequest{
			Title:       "Repetitive Clip",
			TargetLevel: "B2",
			Subtitles:   subs,
		})
		require.NotNil(t, plan)
		assert.NotEmpty(t, plan.Vocabulary)
		assert.Len(t, plan.ComprehensionQuestions, 1, "identical repeated cues should not spawn duplicate questions")
		assertAllTranscriptQuotesGrounded(t, plan, subs)
	})

	t.Run("multilingual subtitles stay grounded without injecting fake English words", func(t *testing.T) {
		subs := []dto.SubtitleCueDTO{
			{Text: "Привіт, сьогодні ми обговорюємо важливий проект разом.", Start: 14.0, End: 18.0},
			{Text: "Necesitamos revisar cuidadosamente toda la documentación técnica.", Start: 22.0, End: 27.0},
		}
		plan := s.generateAlgorithmicLessonPlan(dto.GenerateLessonRequest{
			Title:       "Multilingual Talk",
			TargetLevel: "B1",
			Subtitles:   subs,
		})
		require.NotNil(t, plan)
		assert.NotEmpty(t, plan.Vocabulary)
		for _, v := range plan.Vocabulary {
			assert.NotEqual(t, "perspective", v.Word)
			assert.NotEqual(t, "clarification", v.Word)
			assert.NotEqual(t, "nuance", v.Word)
		}
		assertAllTranscriptQuotesGrounded(t, plan, subs)
	})

	t.Run("sanitizes blob URLs and file extensions from lesson title across all sections", func(t *testing.T) {
		subs := []dto.SubtitleCueDTO{
			{Text: "This is a story of boy meets girl.", Start: 65.0, End: 68.0},
			{Text: "The boy, Tom Hansen of Margate, New Jersey, grew up believing that he'd never truly be happy until the day he met his soulmate.", Start: 73.0, End: 80.0},
			{Text: "You should have told me earlier about the architecture project.", Start: 420.0, End: 425.0},
			{Text: "If we had waited a little longer, everything would have changed.", Start: 1200.0, End: 1205.0},
		}
		req := dto.GenerateLessonRequest{
			Title:       "blob:https://substreamedu.com/d8ce3d92-d6fc-49bd-ba3c-6ccd81f7c123",
			TargetLevel: "A2",
			Subtitles:   subs,
		}

		plan := s.generateAlgorithmicLessonPlan(req)
		require.NotNil(t, plan)
		assert.NotContains(t, plan.Title, "blob:")
		assert.NotContains(t, plan.Summary, "blob:")
		assert.NotContains(t, plan.HomeworkIdea, "blob:")
		for _, q := range plan.ComprehensionQuestions {
			assert.NotContains(t, q.Question, "blob:")
		}
		for _, sp := range plan.SpeakingPrompts {
			assert.NotContains(t, sp, "blob:")
		}
		assertAllTranscriptQuotesGrounded(t, plan, subs)
	})

	t.Run("filters out mid-sentence proper nouns and generic placeholder definitions", func(t *testing.T) {
		subs := []dto.SubtitleCueDTO{
			{Text: "This is a story of boy meets girl.", Start: 65.0, End: 68.0},
			{Text: "The boy, Tom Hansen of Margate, New Jersey, grew up believing that he'd never truly be happy until the day he met his soulmate.", Start: 73.0, End: 80.0},
		}
		req := dto.GenerateLessonRequest{
			Title:       "500.Days.of.Summer.2009.1080p.BluRay.srt",
			TargetLevel: "A2",
			Subtitles:   subs,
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
		assertAllTranscriptQuotesGrounded(t, plan, subs)
	})

	t.Run("extracts authentic grammar example and gap-fill from video subtitles", func(t *testing.T) {
		subs := []dto.SubtitleCueDTO{
			{Text: "You should have respected the agreement before launching the platform.", Start: 180.0, End: 185.0},
			{Text: "Even though the servers were overloaded, the network stayed online.", Start: 640.0, End: 646.0},
		}
		req := dto.GenerateLessonRequest{
			Title:       "The Social Network",
			TargetLevel: "B2",
			Subtitles:   subs,
		}

		plan := s.generateAlgorithmicLessonPlan(req)
		require.NotEmpty(t, plan.GrammarFocus)
		gf := plan.GrammarFocus[0]
		assert.NotEqual(t, "Authentic dialogue extracted from video playback.", gf.ExampleFromVideo)
		assert.Contains(t, gf.ExerciseGapFill, "___")
		assert.NotEmpty(t, gf.ExerciseAnswer)
		assert.Equal(t, dto.LessonSourceTranscriptQuote, gf.SourceType)
		require.NotNil(t, gf.CueRef)
		assert.Equal(t, 0, gf.CueRef.CueIndex)
		assertAllTranscriptQuotesGrounded(t, plan, subs)
	})
}

func TestGroundLessonPlan_WordformMatchingAndHallucinationRejection(t *testing.T) {
	subs := []dto.SubtitleCueDTO{
		{Text: "He grew up believing he would meet his soulmate one day.", Start: 73.0, End: 80.0},
		{Text: "You should have told me earlier about the architecture project.", Start: 420.0, End: 425.0},
	}

	aiPlan := &dto.LessonPlan{
		Title: "Grounding Check",
		Level: "B2",
		Vocabulary: []dto.LessonVocabularyItem{
			{
				// Wordform match ("believe" matches "believing") with wrong timestamp -> snaps to 73.0!
				Word:         "believe",
				Definition:   "Accept as true.",
				Context:      "Hallucinated context",
				TimestampSec: 999.0,
				CEFR:         "B1",
			},
			{
				// Completely fabricated word & timestamp -> MUST be dropped!
				Word:         "quantumflux",
				Definition:   "Invented term.",
				Context:      "Fabricated line never spoken.",
				TimestampSec: 10.0,
				CEFR:         "C1",
			},
		},
		GrammarFocus: []dto.LessonGrammarPoint{
			{
				Pattern:          "Modal Perfect",
				Rule:             "should have + V3",
				ExampleFromVideo: "You should have told me earlier about the architecture project.",
				ExerciseGapFill:  "You ___ me earlier about the architecture project.",
				ExerciseAnswer:   "should have told",
			},
			{
				Pattern:          "Synthetic Conditional",
				Rule:             "If + past simple, would + verb",
				ExampleFromVideo: "If she studied harder, she would pass the exam.",
				ExerciseGapFill:  "If she ___ harder, she would pass the exam.",
				ExerciseAnswer:   "studied",
			},
		},
		ComprehensionQuestions: []dto.LessonQuestion{
			{
				Question:     "At 07:00, what did the speaker say about the architecture project?",
				Type:         "multiple-choice",
				Options:      []string{"They should have been told earlier", "They canceled it"},
				CorrectIndex: 0,
				Explanation:  "Stated at 07:00.",
			},
			{
				// Fabricated timestamp 02:30 (150s) not in transcript -> MUST be dropped!
				Question:     "At 02:30, why did the astronaut leave Mars?",
				Type:         "multiple-choice",
				Options:      []string{"Low oxygen", "Storm"},
				CorrectIndex: 0,
				Explanation:  "Fabricated scene at 02:30.",
			},
		},
	}

	grounded := GroundLessonPlan(aiPlan, subs, "ai")
	require.NotNil(t, grounded.DraftStatus)

	// 1. Vocab: "believe" snapped to cue 0 (73.0s); "quantumflux" dropped.
	require.Len(t, grounded.Vocabulary, 1)
	assert.Equal(t, "believe", grounded.Vocabulary[0].Word)
	assert.Equal(t, 73.0, grounded.Vocabulary[0].TimestampSec)
	assert.Equal(t, dto.LessonSourceTranscriptQuote, grounded.Vocabulary[0].SourceType)
	require.NotNil(t, grounded.Vocabulary[0].CueRef)
	assert.Equal(t, 0, grounded.Vocabulary[0].CueRef.CueIndex)

	// 2. Grammar: real quote marked transcript_quote with CueRef; synthetic marked teaching_example with nil CueRef.
	require.Len(t, grounded.GrammarFocus, 2)
	assert.Equal(t, dto.LessonSourceTranscriptQuote, grounded.GrammarFocus[0].SourceType)
	require.NotNil(t, grounded.GrammarFocus[0].CueRef)
	assert.Equal(t, 1, grounded.GrammarFocus[0].CueRef.CueIndex)
	assert.Equal(t, dto.LessonSourceTeachingExample, grounded.GrammarFocus[1].SourceType)
	assert.Nil(t, grounded.GrammarFocus[1].CueRef)

	// 3. Questions: 07:00 (420s) kept with CueRef 1; fabricated 02:30 dropped.
	require.Len(t, grounded.ComprehensionQuestions, 1)
	assert.Equal(t, dto.LessonSourceTranscriptQuote, grounded.ComprehensionQuestions[0].SourceType)
	require.NotNil(t, grounded.ComprehensionQuestions[0].CueRef)
	assert.Equal(t, 1, grounded.ComprehensionQuestions[0].CueRef.CueIndex)

	assert.Equal(t, 2, grounded.DraftStatus.DroppedUnverified)
}

func TestAIService_GenerateLessonPlan_ProviderOutageAndMalformedJSON(t *testing.T) {
	subs := []dto.SubtitleCueDTO{
		{Text: "You should have respected the agreement before launching the platform.", Start: 180.0, End: 185.0},
		{Text: "Even though the servers were overloaded, the network stayed online.", Start: 640.0, End: 646.0},
	}

	t.Run("provider outage falls back to grounded transcript extraction", func(t *testing.T) {
		srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
			w.WriteHeader(http.StatusServiceUnavailable)
		}))
		defer srv.Close()

		ai := NewAIService("test-key", "", "", nil, zap.NewNop())
		ai.deepseekURL = srv.URL

		plan, err := ai.GenerateLessonPlan(context.Background(), dto.GenerateLessonRequest{
			Title:       "Server Outage Test",
			TargetLevel: "B2",
			Subtitles:   subs,
		})
		require.NoError(t, err)
		require.NotNil(t, plan)
		require.NotNil(t, plan.DraftStatus)
		assert.Equal(t, "transcript_fallback", plan.DraftStatus.ProviderUsed)
		assertAllTranscriptQuotesGrounded(t, plan, subs)
	})

	t.Run("malformed AI JSON falls back without fabricated quotes", func(t *testing.T) {
		srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
			w.Header().Set("Content-Type", "application/json")
			_, _ = w.Write([]byte(`{"choices":[{"message":{"content":"{not valid json at all"}}]}`))
		}))
		defer srv.Close()

		ai := NewAIService("test-key", "", "", nil, zap.NewNop())
		ai.deepseekURL = srv.URL

		plan, err := ai.GenerateLessonPlan(context.Background(), dto.GenerateLessonRequest{
			Title:       "Malformed JSON Test",
			TargetLevel: "B2",
			Subtitles:   subs,
		})
		require.NoError(t, err)
		require.NotNil(t, plan)
		require.NotNil(t, plan.DraftStatus)
		assert.Equal(t, "transcript_fallback", plan.DraftStatus.ProviderUsed)
		assertAllTranscriptQuotesGrounded(t, plan, subs)
	})
}

func TestGroundingRejectsInventedDetails(t *testing.T) {
	const line = "The team approved the final project."
	plan := &dto.LessonPlan{
		Vocabulary:   []dto.LessonVocabularyItem{{Word: "spaceship", Context: line, TimestampSec: 10}},
		GrammarFocus: []dto.LessonGrammarPoint{{ExampleFromVideo: "The team rejected the final project."}},
		ComprehensionQuestions: []dto.LessonQuestion{
			{Question: "At 00:10 why did the astronaut fly to Jupiter?", Options: []string{"Fuel", "Oxygen"}},
			{Question: "At 00:10 what did the team approve?", Options: []string{"Project", "Budget"}, CorrectIndex: 5},
		},
	}
	GroundLessonPlan(plan, []dto.SubtitleCueDTO{{Text: line, Start: 10, End: 14}}, "ai")
	assert.Empty(t, plan.Vocabulary)
	assert.Empty(t, plan.GrammarFocus)
	assert.Empty(t, plan.ComprehensionQuestions)
}

func TestGroundingChecksAllQuotedClaims(t *testing.T) {
	const question = "What did the team approve?"
	plan := &dto.LessonPlan{ComprehensionQuestions: []dto.LessonQuestion{
		{Question: question, Options: []string{"Project", "Budget"}, Explanation: `They said "invented text".`},
		{Question: question + " “The team’s spaceship landed”", Options: []string{"Project", "Budget"}},
		{Question: question + " “no”", Options: []string{"Project", "Budget"}},
		{Question: question, Options: []string{"«no»", "Budget"}},
		{Question: question, Options: []string{"Project", `"unrelated distractor"`}},
	}}
	GroundLessonPlan(plan, []dto.SubtitleCueDTO{{Text: "The team approved the final project.", Start: 10, End: 14}}, "ai")
	require.Len(t, plan.ComprehensionQuestions, 1)
	assert.Equal(t, "Project", plan.ComprehensionQuestions[0].Options[0])
	assert.Empty(t, plan.ComprehensionQuestions[0].Explanation)
}

func TestGeneratedQuestionNeedsExplicitKey(t *testing.T) {
	var plan dto.LessonPlan
	require.NoError(t, decodeGeneratedLesson([]byte(`{"comprehension_questions":[{},{"correct_index":null},{"correct_index":0},{"options":["A","B"],"answer":"B"},{"options":["A","a"],"answer":"a"}]}`), &plan))
	require.Len(t, plan.ComprehensionQuestions, 5)
	for i, want := range []int{-1, -1, 0, 1, -1} {
		assert.Equal(t, want, plan.ComprehensionQuestions[i].CorrectIndex)
	}
}

func TestStudioRejectsUnsupportedExercises(t *testing.T) {
	const line = "The team approved the new budget."
	plan := &dto.LessonPlan{
		ComprehensionQuestions: []dto.LessonQuestion{
			{Question: "When did they visit Mars?", Options: []string{"Friday", "Monday"}},
			{Question: "What did the team approve?", Options: []string{"Budget", " budget "}},
			{Question: "What did the team approve?", Options: []string{"Spaceship", "Budget"}, Explanation: `"The team approved the new budget."`},
		},
		GrammarFocus: []dto.LessonGrammarPoint{{Pattern: "Past simple", Rule: "Past action", ExampleFromVideo: line, ExerciseGapFill: "The team ___ the new budget.", ExerciseAnswer: "rejected"}},
	}
	GroundLessonPlan(plan, []dto.SubtitleCueDTO{{Text: line}}, "ai")
	assert.Empty(t, plan.ComprehensionQuestions)
	assert.Empty(t, plan.GrammarFocus)
}

func TestStudioFallbackUsesOnlyRealChoices(t *testing.T) {
	input := []dto.SubtitleCueDTO{
		{Text: "We should have respected the agreement before leaving.", Start: 12, End: 16},
		{Text: "The telescope captured several spectacular images.", Start: 18, End: 22},
	}
	plan := (&AIService{}).generateAlgorithmicLessonPlan(dto.GenerateLessonRequest{Subtitles: input})
	require.NotEmpty(t, plan.ComprehensionQuestions)
	for _, q := range plan.ComprehensionQuestions {
		require.NotNil(t, q.CueRef)
		for _, opt := range q.Options {
			assert.Contains(t, input[0].Text+" "+input[1].Text, opt)
		}
		assert.Contains(t, q.CueRef.Quote, q.Options[q.CorrectIndex])
	}
	for _, v := range plan.Vocabulary {
		assert.NotContains(t, v.Definition, "Content vocabulary")
	}
}

func TestGroundingKeepsAClockTimeInLinesWithoutTime(t *testing.T) {
	plan := &dto.LessonPlan{ComprehensionQuestions: []dto.LessonQuestion{{
		Question: "When does the last train leave?", Type: "multiple-choice", Options: []string{"at noon", "at 10:30"}, CorrectIndex: 1,
		Explanation: `The line says "The last train leaves at 10:30 from the old station."`,
	}}}
	// The lesson editor sends lines without start and end.
	got := GroundLessonPlan(plan, []dto.SubtitleCueDTO{{Text: "The last train leaves at 10:30 from the old station."}}, "ai")
	require.Len(t, got.ComprehensionQuestions, 1)
}

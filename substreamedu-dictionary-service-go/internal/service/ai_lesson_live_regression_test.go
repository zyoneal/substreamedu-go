package service

import (
	"testing"

	"github.com/stretchr/testify/require"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/dto"
)

func TestLessonEvidencePrefersSpecificSubtitle(t *testing.T) {
	cues := []dto.SubtitleCueDTO{
		{Text: "The colors on this chart show wind speed.", Start: 10, End: 13},
		{Text: "Green indicates low speeds and red indicates high speeds.", Start: 13, End: 18},
	}
	q := dto.LessonQuestion{Question: "What does red show on this chart?", Options: []string{"High wind speeds", "Low wind speeds"}, Explanation: "The presenter says 'red indicates high speeds'."}
	for _, explanation := range []string{q.Explanation, "The red display indicates high wind speeds."} {
		q.Explanation = explanation
		p := GroundLessonPlan(&dto.LessonPlan{ComprehensionQuestions: []dto.LessonQuestion{q}}, cues, "ai")
		require.Len(t, p.ComprehensionQuestions, 1)
		require.Equal(t, 1, p.ComprehensionQuestions[0].CueRef.CueIndex)
	}
	q.Explanation = "The presenter says 'a fictional hurricane'."
	p := GroundLessonPlan(&dto.LessonPlan{ComprehensionQuestions: []dto.LessonQuestion{q}}, cues, "ai")
	require.Empty(t, p.ComprehensionQuestions)
}

func TestLessonIgnoresSoundCaptions(t *testing.T) {
	cues := []dto.SubtitleCueDTO{{Text: "Music throughout"}, {Text: "We should have respected the agreement before leaving."}, {Text: "beeping"}}
	p := (&AIService{}).generateAlgorithmicLessonPlan(dto.GenerateLessonRequest{Subtitles: cues})
	require.NotEmpty(t, p.ComprehensionQuestions)
	for _, q := range p.ComprehensionQuestions {
		require.Equal(t, 1, q.CueRef.CueIndex)
		for _, answer := range q.Options {
			require.Contains(t, cues[1].Text, answer)
		}
	}
}

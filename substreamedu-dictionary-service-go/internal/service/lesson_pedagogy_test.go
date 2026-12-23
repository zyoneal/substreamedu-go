package service

import (
	"encoding/json"
	"testing"

	"github.com/stretchr/testify/require"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/dto"
)

func TestLessonPracticeLevel(t *testing.T) {
	p := dto.LessonPlan{Level: "A2", Vocabulary: []dto.LessonVocabularyItem{{Word: "look down", CEFR: "A1"}, {Word: "pressure", CEFR: "B2"}, {Word: "the place where we went", CEFR: "A2"}}}
	selectPractice(&p)
	require.Len(t, p.Vocabulary, 1)
	require.Equal(t, "look down", p.Vocabulary[0].Word)
	p.Level = "C1"
	p.ComprehensionQuestions = []dto.LessonQuestion{{Question: "How many people came?"}, {Question: "Which detail suggests doubt?"}}
	selectPractice(&p)
	require.Len(t, p.ComprehensionQuestions, 1)
	require.Equal(t, "Which detail suggests doubt?", p.ComprehensionQuestions[0].Question)
}

func TestLessonSentence(t *testing.T) {
	cues := []dto.SubtitleCueDTO{{Text: "My role", End: 2}, {Text: "is to make sure", Start: 2, End: 4}, {Text: "we have enough time.", Start: 4, End: 6}}
	p := dto.LessonPlan{GrammarFocus: []dto.LessonGrammarPoint{{ExerciseGapFill: "is to ___", ExerciseAnswer: "make sure", ExampleFromVideo: cues[1].Text, CueRef: &dto.LessonCueRef{CueIndex: 1, Quote: cues[1].Text}}}}
	completePractice(&p, cues)
	g := p.GrammarFocus[0]
	require.Equal(t, "My role is to ___ we have enough time.", g.ExerciseGapFill)
	require.Equal(t, "My role is to make sure we have enough time.", g.ExampleFromVideo)
	require.Equal(t, cues[1].Text, g.CueRef.Quote)
	for _, next := range []dto.SubtitleCueDTO{{Text: "we have enough time.", Start: 8, End: 10}, {Text: "[music]", Start: 4, End: 5}, {Text: "- someone else", Start: 4, End: 5}, {Text: "we make sure.", Start: 4, End: 5}} {
		cues[2] = next
		p.GrammarFocus[0].ExampleFromVideo = cues[1].Text
		p.GrammarFocus[0].ExerciseGapFill = "is to ___"
		completePractice(&p, cues)
		require.Equal(t, "is to ___", p.GrammarFocus[0].ExerciseGapFill)
	}
}

func TestPracticeSplitClauseAfterGrounding(t *testing.T) {
	cues := []dto.SubtitleCueDTO{
		{Text: "My task is to check that", Start: 1, End: 3},
		{Text: "all the suggestions are incorporated into", Start: 3, End: 5},
		{Text: "the final version.", Start: 5.1, End: 7},
	}
	var p dto.LessonPlan
	raw := []byte(`{"grammar_focus":[{"pattern":"Passive","rule":"Use be plus past participle.","line":2,"exercise_answer":"are incorporated"}]}`)
	require.NoError(t, decodeVideoLesson(raw, &p, cues))
	GroundLessonPlan(&p, cues, "ai")
	completePractice(&p, cues)
	require.Len(t, p.GrammarFocus, 1)
	g := p.GrammarFocus[0]
	require.Equal(t, "My task is to check that all the suggestions ___ into the final version.", g.ExerciseGapFill)
	require.Equal(t, 1, g.CueRef.CueIndex)
	require.Equal(t, 3.0, g.CueRef.StartSec)
}

func TestPracticeGrammarEvidence(t *testing.T) {
	for _, tc := range []struct{ pattern, answer, line, want string }{
		{"will + verb", "will Artemis", "How will Artemis astronauts train?", "will"},
		{"Passive voice", "seal", "Tape the box and seal the top.", ""},
		{"Passive voice", "sealed", "The box was sealed yesterday.", "sealed"},
		{"Passive voice", "are incorporated", "Ideas are incorporated into the plan.", "are incorporated"},
		{"Future", "will be", "We will be ready.", "will be"},
	} {
		var p dto.LessonPlan
		raw, _ := json.Marshal(map[string]any{"grammar_focus": map[string]any{"pattern": tc.pattern, "line": 1, "exercise_answer": tc.answer}})
		require.NoError(t, decodeVideoLesson(raw, &p, []dto.SubtitleCueDTO{{Text: tc.line}}))
		require.Equal(t, tc.want, p.GrammarFocus[0].ExerciseAnswer)
	}
}

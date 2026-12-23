package service

import (
	"encoding/json"
	"testing"

	"github.com/stretchr/testify/require"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/dto"
)

func TestLessonChoiceAssembly(t *testing.T) {
	cues := []dto.SubtitleCueDTO{{Text: "Does the team have the infrastructure to succeed?"}, {Text: "How will they be trained?"}}
	item := map[string]any{"question": "Which noun refers to practical support?", "answer": "infrastructure", "distractors": []string{"training", "representation"}, "explanation": "This means systems needed for work.", "line": 1}
	decode := func() *dto.LessonPlan {
		b, err := json.Marshal(map[string]any{"comprehension_questions": []any{item}})
		require.NoError(t, err)
		p := new(dto.LessonPlan)
		require.NoError(t, decodeVideoLesson(b, p, cues))
		return GroundLessonPlan(p, cues, "ai")
	}
	p := decode()
	require.Len(t, p.ComprehensionQuestions, 1)
	q := p.ComprehensionQuestions[0]
	require.Len(t, q.Options, 3)
	require.Equal(t, "infrastructure", q.Options[q.CorrectIndex])
	require.Equal(t, 0, q.CueRef.CueIndex)
	item["line"] = 2
	require.Empty(t, decode().ComprehensionQuestions)
	delete(item, "line")
	require.Len(t, decode().ComprehensionQuestions, 1)
	cues = append(cues, cues[0])
	require.Empty(t, decode().ComprehensionQuestions)
	item["line"] = 1
	for _, bad := range [][]string{{"training", "Training!"}, {"Infrastructure.", "support"}, {"training", ""}, {"example"}, {"a", "b", "c"}} {
		item["distractors"] = bad
		require.Empty(t, decode().ComprehensionQuestions)
	}
}
func TestLessonRejectsSplitChoices(t *testing.T) {
	cues := []dto.SubtitleCueDTO{{Text: "Is the team ready? Does", End: 2}, {Text: "it have enough support?", Start: 2, End: 4}, {Text: "Who leads it?", Start: 4, End: 5}}
	var p dto.LessonPlan
	require.NoError(t, decodeVideoLesson([]byte(`{"comprehension_questions":[{"question":"Which line checks resources?","option_lines":[1,2,3],"correct_index":1}]}`), &p, cues))
	GroundLessonPlan(&p, cues, "ai")
	require.Empty(t, p.ComprehensionQuestions)
}

func TestChoicePositionsAndSource(t *testing.T) {
	cues := []dto.SubtitleCueDTO{{Text: "They considered the train."}, {Text: "They chose the bus."}}
	raw := []byte(`{"comprehension_questions":[
 {"question":"Which option was considered?","answer":"the train","distractors":["a car","a boat"],"line":1,"explanation":"An option was discussed."},
 {"question":"What was the final choice?","answer":"the bus","distractors":["a taxi","a bike"],"line":2,"explanation":"This was their decision."},
 {"question":"What came next?","answer":"the ferry","distractors":["a car","a van"],"line":2,"explanation":"Invented."}
 ]}`)
	var p dto.LessonPlan
	require.NoError(t, decodeVideoLesson(raw, &p, cues))
	GroundLessonPlan(&p, cues, "ai")
	require.Len(t, p.ComprehensionQuestions, 2)
	a, b := p.ComprehensionQuestions[0], p.ComprehensionQuestions[1]
	require.NotEqual(t, a.CorrectIndex, b.CorrectIndex)
	require.Equal(t, "the train", a.Options[a.CorrectIndex])
	require.Equal(t, "the bus", b.Options[b.CorrectIndex])
	require.Equal(t, 1, b.CueRef.CueIndex)
	require.Equal(t, 1, p.DraftStatus.DroppedUnverified)
}

func TestIncompleteAnswerAtLineBreak(t *testing.T) {
	for _, tc := range []struct {
		a, b, answer string
		keep         bool
	}{
		{"My role is making sure that science,", "all our objectives, comes first.", "making sure that science", false},
		{"The goals are incorporated into the Artemis", "missions this year.", "incorporated into the Artemis", false},
		{"They are taking pictures,", "and sending them home.", "taking pictures", true},
		{"We want to make sure that science", "has a role.", "make sure", true},
	} {
		cues := []dto.SubtitleCueDTO{{Text: tc.a, End: 2}, {Text: tc.b, Start: 2, End: 4}}
		raw, _ := json.Marshal(map[string]any{"comprehension_questions": map[string]any{"line": 1, "question": "Which phrase?", "answer": tc.answer, "distractors": []string{"option one", "option two"}, "explanation": "The phrase is present."}})
		var p dto.LessonPlan
		require.NoError(t, decodeVideoLesson(raw, &p, cues))
		GroundLessonPlan(&p, cues, "ai")
		require.Equal(t, tc.keep, len(p.ComprehensionQuestions) > 0, tc.answer)
	}
}

func TestChoicesRejectTrailingConjunction(t *testing.T) {
	for _, fragment := range []string{"Look down and", "we moved because", "the flight or"} {
		q := dto.LessonQuestion{Explanation: "A time marker."}
		require.False(t, assembleChoices(&q, "a few days before", []string{"for the first time", fragment}, 0))
	}
}

func TestReasonQuestionsNeedACause(t *testing.T) {
	const question = "Why does Tom say he had not thought about liking Summer as more than a friend?"
	for _, tc := range []struct {
		stem, answer, other string
		keep                bool
	}{
		{question, "I hadn't really thought about", "No reason", false},
		{question, "I hadn’t really thought about", "to avoid a fight", false},
		{"Why did Tom leave early?", "to catch the train", "I don't know", false},
		{"Why did Tom leave early?", "to catch the train", "to call his sister", true},
		{"What did Tom say when asked?", "No reason", "I don't know", true},
	} {
		cues := []dto.SubtitleCueDTO{{Text: tc.answer + "."}}
		p := &dto.LessonPlan{ComprehensionQuestions: []dto.LessonQuestion{{
			Question: tc.stem, Options: []string{tc.answer, tc.other, "to help a friend"}, CorrectIndex: 0,
			Explanation: "The speaker says \"" + cues[0].Text + "\".",
		}}}
		GroundLessonPlan(p, cues, "ai")
		require.Equal(t, tc.keep, len(p.ComprehensionQuestions) == 1, tc.answer)
	}
}

func TestReasonEvidenceInDialogue(t *testing.T) {
	for _, tc := range []struct {
		stem, answer, line string
		keep               bool
	}{
		{"Why does Paul ask Tom about the girl he has been obsessing over?", "We kissed", "We- We kissed.", false},
		{"Why does Tom say he will wait for Autumn after she mentions meeting someone?", "We'll figure it out.", "Well, then I'll just, uh- I'll wait for you- We- We'll figure it out.", false},
		{"What does Tom reveal happened between them?", "We kissed", "We- We kissed.", true},
		{"Which phrase suggests they can find a solution together?", "We'll figure it out.", "Well, then I'll just, uh- I'll wait for you- We- We'll figure it out.", true},
		{"Why did they leave?", "the train was late", "They left because the train was late.", true},
		{"Why did they leave?", "they left", "They left because the train was late.", false},
		{"Why did they leave?", "to catch the train", "They left to catch the train.", true},
	} {
		t.Run(tc.stem+tc.answer, func(t *testing.T) {
			cues := []dto.SubtitleCueDTO{{Text: tc.line}}
			item := map[string]any{"question": tc.stem, "answer": tc.answer, "line": 1, "distractors": []string{"to see a friend", "to buy a ticket"}, "explanation": "The speaker confirms it."}
			raw, err := json.Marshal(map[string]any{"comprehension_questions": []any{item}})
			require.NoError(t, err)
			plan := new(dto.LessonPlan)
			require.NoError(t, decodeVideoLesson(raw, plan, cues))
			GroundLessonPlan(plan, cues, "ai")
			require.Equal(t, tc.keep, len(plan.ComprehensionQuestions) == 1)
		})
	}
}

package repository

import "testing"

func TestGradeLessonSubmission_ExactAndCaseInsensitive(t *testing.T) {
	lessonJSON := []byte(`{
		"comprehension_questions": [
			{"correct_index": 1},
			{"correct_index": 0},
			{"correct_index": 2}
		],
		"grammar_focus": [
			{"exercise_answer": "have been working"},
			{"exercise_answer": "would have gone"},
			{"exercise_answer": ""}
		]
	}`)

	score, maxScore := GradeLessonSubmission(
		lessonJSON,
		map[string]int{"0": 1, "1": 2, "2": 2},
		map[string]string{"0": "  Have Been Working ", "1": "wrong"},
	)

	if maxScore != 5 {
		t.Fatalf("expected maxScore=5 (3 comprehension + 2 non-empty grammar), got %d", maxScore)
	}
	if score != 3 {
		t.Fatalf("expected score=3 (2 comprehension + 1 grammar), got %d", score)
	}
}

func TestGradeLessonSubmission_MalformedOrEmpty(t *testing.T) {
	score, maxScore := GradeLessonSubmission([]byte(`not-json`), nil, nil)
	if score != 0 || maxScore != 0 {
		t.Fatalf("expected 0/0 on invalid JSON, got %d/%d", score, maxScore)
	}
}

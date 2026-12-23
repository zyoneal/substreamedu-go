package dto

import "time"

const (
	// LessonSourceTranscriptQuote marks an item verified against an actual subtitle cue.
	LessonSourceTranscriptQuote = "transcript_quote"
	// LessonSourceTeachingExample marks a synthetic instructional example (not a quote from the video).
	LessonSourceTeachingExample = "teaching_example"
)

// SubtitleCueDTO represents a single subtitle cue with timing.
type SubtitleCueDTO struct {
	Text  string  `json:"text"`
	Start float64 `json:"start"`
	End   float64 `json:"end"`
}

// LessonCueRef links a lesson claim or quote to a verified subtitle cue.
type LessonCueRef struct {
	Quote    string  `json:"quote"`
	CueIndex int     `json:"cue_index"`
	StartSec float64 `json:"start_sec"`
	EndSec   float64 `json:"end_sec"`
}

// LessonDraftStatus reports transcript grounding quality and incomplete sections before publishing.
type LessonDraftStatus struct {
	SuggestedAction    string   `json:"suggested_action,omitempty"`
	ProviderUsed       string   `json:"provider_used,omitempty"`
	IncompleteSections []string `json:"incomplete_sections,omitempty"`
	GroundedQuoteCount int      `json:"grounded_quote_count"`
	DroppedUnverified  int      `json:"dropped_unverified,omitempty"`
	IsPartial          bool     `json:"is_partial"`
}

// GenerateLessonRequest is the payload sent to generate a complete lesson plan.
type GenerateLessonRequest struct {
	Title       string           `json:"title"`
	Language    string           `json:"language"`
	TargetLevel string           `json:"target_level"` // "A2", "B1", "B2", "C1"
	MediaSource string           `json:"media_source,omitempty"`
	YoutubeID   string           `json:"youtube_id,omitempty"`
	Transcript  string           `json:"transcript,omitempty"`
	CustomFocus string           `json:"custom_focus,omitempty"`
	Subtitles   []SubtitleCueDTO `json:"subtitles,omitempty"`
}

// LessonVocabularyItem represents a key vocabulary word or chunk taught in the lesson.
type LessonVocabularyItem struct {
	CueRef       *LessonCueRef `json:"cue_ref,omitempty"`
	Word         string        `json:"word"`
	Definition   string        `json:"definition"`
	Context      string        `json:"context"`
	CEFR         string        `json:"cefr"`
	SourceType   string        `json:"source_type,omitempty"`
	TimestampSec float64       `json:"timestamp_sec"`
}

// LessonQuestion represents a comprehension question with answer options.
type LessonQuestion struct {
	CueRef       *LessonCueRef `json:"cue_ref,omitempty"`
	Question     string        `json:"question"`
	Type         string        `json:"type"` // "multiple-choice" or "true-false"
	Explanation  string        `json:"explanation"`
	SourceType   string        `json:"source_type,omitempty"`
	Options      []string      `json:"options"`
	CorrectIndex int           `json:"correct_index"`
}

// LessonGrammarPoint represents a grammar structure extracted from the video or teaching example.
type LessonGrammarPoint struct {
	CueRef           *LessonCueRef `json:"cue_ref,omitempty"`
	Pattern          string        `json:"pattern"`
	Rule             string        `json:"rule"`
	ExampleFromVideo string        `json:"example_from_video"`
	ExerciseGapFill  string        `json:"exercise_gap_fill"`
	ExerciseAnswer   string        `json:"exercise_answer"`
	SourceType       string        `json:"source_type,omitempty"`
}

// LessonPlan represents the full structured educational worksheet.
type LessonPlan struct {
	DraftStatus            *LessonDraftStatus     `json:"draft_status,omitempty"`
	Title                  string                 `json:"title"`
	Level                  string                 `json:"level"`
	Summary                string                 `json:"summary"`
	HomeworkIdea           string                 `json:"homework_idea"`
	Vocabulary             []LessonVocabularyItem `json:"vocabulary"`
	ComprehensionQuestions []LessonQuestion       `json:"comprehension_questions"`
	GrammarFocus           []LessonGrammarPoint   `json:"grammar_focus"`
	SpeakingPrompts        []string               `json:"speaking_prompts"`
	EstimatedTimeMin       int                    `json:"estimated_time_min"`
}

// SaveLessonRequest is used to publish or update a lesson.
type SaveLessonRequest struct {
	ReviewSource []SubtitleCueDTO `json:"review_source,omitempty" binding:"max=90"`
	Title        string           `json:"title" binding:"required"`
	TargetLevel  string           `json:"target_level"`
	MediaSource  string           `json:"media_source"`
	YoutubeID    string           `json:"youtube_id"`
	Content      LessonPlan       `json:"content" binding:"required"`
}

// LessonResponse represents a saved lesson returned to the client.
type LessonResponse struct {
	Assigned    bool       `json:"assigned,omitempty"`
	CreatedAt   time.Time  `json:"created_at"`
	UpdatedAt   time.Time  `json:"updated_at"`
	UserID      *string    `json:"user_id,omitempty"`
	ID          string     `json:"id"`
	ShareToken  string     `json:"share_token"`
	Title       string     `json:"title"`
	TargetLevel string     `json:"target_level"`
	MediaSource string     `json:"media_source"`
	YoutubeID   string     `json:"youtube_id"`
	Content     LessonPlan `json:"content"`
}

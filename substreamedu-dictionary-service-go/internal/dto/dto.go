package dto

import (
	"strings"
	"time"

	"github.com/google/uuid"
)

type ApiResponse struct {
	Status	string		`json:"status"`
	Message	string		`json:"message"`
	Data	interface{}	`json:"data,omitempty"`
}

type PaginatedResponse struct {
	Items		interface{}	`json:"items"`
	NextCursor	*int64		`json:"nextCursor,omitempty"`
	HasMore		bool		`json:"hasMore"`
	TotalCount	int64		`json:"totalCount"`
}

type DictionaryItemDto struct {
	ID			int64		`json:"id"`
	UserID			uuid.UUID	`json:"userId"`
	HighlightedText		string		`json:"highlightedText"`
	TranslatedText		string		`json:"translatedText"`
	Transcription		string		`json:"transcription"`
	Context			string		`json:"context"`
	ResourceName		string		`json:"resourceName"`
	Status			string		`json:"status"`
	NextRepetitionDate	*time.Time	`json:"nextRepetitionDate"`
	DifficultyScore		float32		`json:"difficultyScore"`
	Definition		string		`json:"definition"`
	ImageUrl		string		`json:"imageUrl"`
	IsLeech			bool		`json:"isLeech"`
	Stability		float32		`json:"stability"`
	Retrievability		float32		`json:"retrievability"`
	RollingRetention	float32		`json:"rollingRetention"`
	CardType		int		`json:"cardType"`
	Category		string		`json:"category"`
	TimestampSec		*int		`json:"timestampSec,omitempty"`
	SourceUrl		string		`json:"sourceUrl,omitempty"`
	Note			string		`json:"note,omitempty"`
	AlreadyExists		bool		`json:"alreadyExists,omitempty"`

	// TotalReviews is the version submitted with the next flashcard answer.
	TotalReviews int `json:"totalReviews"`
}

type LexemeLightDto struct {
	ID		int64	`json:"id"`
	HighlightedText	string	`json:"highlightedText"`
	TranslatedText	string	`json:"translatedText"`
	Definition	string	`json:"definition"`
	CardType	int	`json:"cardType"`
	Status		string	`json:"status,omitempty"`
	RepetitionLevel	int	`json:"repetitionLevel,omitempty"`
}

// ReviewTiming describes the next short step and the earliest reverse prompt.
type ReviewTiming struct {
	NextLearningDue    *time.Time `json:"nextLearningDue,omitempty"`
	NextProductionDate string     `json:"nextProductionDate,omitempty"`
}

// RecallSample counts unassisted first attempts at a study milestone.
type RecallSample struct {
	Correct  int `json:"correct"`
	Attempts int `json:"attempts"`
}

// DirectionProgress describes one side of a vocabulary pair.
type DirectionProgress struct {
	Started  int          `json:"started"`
	Mastered int          `json:"mastered"`
	Day7     RecallSample `json:"day7"`
	Day30    RecallSample `json:"day30"`
}

type DailySessionDto struct {
	ReviewTiming
	Cards               []DictionaryItemDto `json:"cards"`
	TotalDictionarySize int64               `json:"totalDictionarySize"`
	// RemainingToday counts all cards open today, including Cards.
	RemainingToday int64 `json:"remainingToday"`
	// ForgottenWords counts words that wait until NextLearningDue or later.
	ForgottenWords int64 `json:"forgottenWords"`
}

// SessionFilter narrows an SRS daily session by resource, category, or item granularity.
type SessionFilter struct {
	ResourceName	string
	Category	string
	ItemKind	string // "", "all", "words", "phrases"
}

// Normalize trims whitespace and canonicalizes ItemKind to "words", "phrases", or "".
func (f SessionFilter) Normalize() SessionFilter {
	kind := ""
	switch f.ItemKind {
	case "words", "phrases":
		kind = f.ItemKind
	}
	return SessionFilter{
		ResourceName:	strings.TrimSpace(f.ResourceName),
		Category:	strings.TrimSpace(f.Category),
		ItemKind:	kind,
	}
}

type UserOverviewDto struct {
	WordCount	int64	`json:"wordCount"`
	ResourceCount	int	`json:"resourceCount"`
}

type TopUserDto struct {
	UserID		uuid.UUID	`json:"userId"`
	WordCount	int64		`json:"wordCount"`
}

// DictionaryStatsDto holds the dashboard numbers. The mastered words are TotalWords - NewWords - LearningWords.
type DictionaryStatsDto struct {
	ReviewTiming
	Recognition     DirectionProgress `json:"recognition"`
	Production      DirectionProgress `json:"production"`
	TotalWords      int64             `json:"totalWords"`
	NewWords        int64             `json:"newWords"`
	LearningWords   int64             `json:"learningWords"`
	DueToday        int64             `json:"dueToday"`
	SessionCards    int64             `json:"sessionCards"`
	SessionDueCards int64             `json:"sessionDueCards"`
	SessionNewCards int64             `json:"sessionNewCards"`
	SessionNewWords int64             `json:"sessionNewWords"`
	StreakDays      int               `json:"streakDays"`
	ReviewedToday   bool              `json:"reviewedToday"`
	WeekDays        []bool            `json:"weekDays"`
	UpcomingDue     []int64           `json:"upcomingDue"`
}

type ReviewResponseDto struct {
	LearningDue      *time.Time        `json:"learningDue,omitempty"`
	Card             DictionaryItemDto `json:"card"`
	NextIntervalDays int               `json:"nextIntervalDays"`
	RepeatInSession  bool              `json:"repeatInSession"`
	Stability        float32           `json:"stability"`
	Retrievability   float32           `json:"retrievability"`
	RollingRetention float32           `json:"rollingRetention"`
	IsLeech          bool              `json:"isLeech"`
	CardType         int               `json:"cardType"`
}

type ReviewRequest struct {
	Rating         string `json:"rating" binding:"required,oneof=forgot remember"`
	ResponseTimeMs int    `json:"responseTimeMs" binding:"required,gt=0,lte=2147483647"`
}

type WordReviewedEvent struct {
	UserID		uuid.UUID	`json:"userId" binding:"required"`
	CardID		int64		`json:"cardId" binding:"required"`
	Rating		string		`json:"rating" binding:"required"`
	ReviewedAt	time.Time	`json:"reviewedAt"`
}

type LeechDetectedEvent struct {
	UserID		uuid.UUID	`json:"userId"`
	CardID		int64		`json:"cardId"`
	Word		string		`json:"word"`
	Context		string		`json:"context"`
	DetectedAt	time.Time	`json:"detectedAt"`
}

type AddWordRequestDto struct {
	HighlightedText	string	`json:"highlightedText" binding:"required"`
	ResourceName	string	`json:"resourceName" binding:"required"`
	Context		string	`json:"context" binding:"required"`
	ExtendedContext	string	`json:"extendedContext,omitempty"`
	Translation	string	`json:"translation" binding:"required"`
	Note		string	`json:"note,omitempty"`
	Transcription	string	`json:"transcription"`
	Definition	string	`json:"definition,omitempty"`
	ImageURL        *string `json:"imageUrl,omitempty"`
	Category	string	`json:"category,omitempty"`
	TimestampSec	*int	`json:"timestampSec,omitempty"`
	SourceUrl	string	`json:"sourceUrl,omitempty"`
}

type UpdateWordRequestDto struct {
	TranslatedText	string	`json:"translatedText"`
	Definition	string	`json:"definition"`
	Context		string	`json:"context"`
	Note		string	`json:"note"`
}

type ImportWordItemDto struct {
	Word		string	`json:"word" binding:"required"`
	Translation	string	`json:"translation"`
	Definition	string	`json:"definition"`
	Context		string	`json:"context"`
	Note		string	`json:"note"`
}

type ImportWordsRequestDto struct {
	ResourceName	string			`json:"resourceName"`
	Items		[]ImportWordItemDto	`json:"items" binding:"required,min=1,max=200"`
}

type ImportWordsResponseDto struct {
	ImportedCount	int	`json:"importedCount"`
	SkippedCount	int	`json:"skippedCount"`
}

type DictionaryRequest struct {
	HighlightedText		string	`json:"highlightedText" binding:"required"`
	Context			string	`json:"context" binding:"required"`
	ExtendedContext		string	`json:"extendedContext,omitempty"`
	LearningLanguage	string	`json:"learningLanguage" binding:"required"`
	FluentLanguage		string	`json:"fluentLanguage" binding:"required"`
	DisableLemmatization	bool	`json:"disableLemmatization,omitempty"`
}

type TranslationMetaDto struct {
	SchemaVersion	string	`json:"schema_version"`
	Confidence	float64	`json:"confidence"`
	ErrorCode	string	`json:"error_code,omitempty"`
}

type TranslationAlternativeDto struct {
	Text      string `json:"text"`
	Register  string `json:"register"`
	UsageNote string `json:"usage_note,omitempty"`
}

type TranslationPronunciationDto struct {
	IPA          string      `json:"ipa"`
	SourceScript interface{} `json:"source_script,omitempty"`
}

type TranslationLinguisticDto struct {
	POS        string      `json:"pos"`
	Lemma      string      `json:"lemma"`
	Morphology interface{} `json:"morphology,omitempty"`
}

type TranslationContextAnalysisDto struct {
	MinimalUnit interface{} `json:"minimal_unit,omitempty"`
	Collocations []string   `json:"collocations"`
	Domain       string     `json:"domain"`
}

// TranslationSense keeps a distinct translation with its own explanation and picture.
type TranslationSense struct {
	Text       string `json:"text"`
	Definition string `json:"definition"`
	ImageURL   string `json:"imageUrl"`
}

type TranslationProdResponse struct {
	Senses                []TranslationSense `json:"senses,omitempty"`
	Translation           string   `json:"translation"`
	Definition            string   `json:"definition"`
	Transcription         string   `json:"transcription"`
	IPA                   string   `json:"ipa"`
	PartOfSpeech          string   `json:"partOfSpeech"`
	Hint                  string   `json:"hint"`
	Style                 string   `json:"style"`
	Register              string   `json:"register"`
	UsageNote             string   `json:"usage_note"`
	RecommendedSelections []string `json:"recommended_selections"`
	OtherMeanings         []string `json:"other_meanings"`
	Chunks                []string `json:"chunks"`
	TypicalContexts       []string `json:"typical_contexts"`
	ImageUrl              string   `json:"imageUrl"`

	Meta            TranslationMetaDto            `json:"meta"`
	Alternatives    []TranslationAlternativeDto    `json:"alternatives"`
	Pronunciation   TranslationPronunciationDto    `json:"pronunciation"`
	Linguistic      TranslationLinguisticDto       `json:"linguistic"`
	ContextAnalysis TranslationContextAnalysisDto  `json:"context_analysis"`
	VisualKeyword   string                         `json:"visual_keyword"`
}

type GenerateTextRequest struct {
	Language  string `json:"language" binding:"required,max=64"`
	CefrLevel string `json:"cefrLevel" binding:"required,max=16"`
	Topic     string `json:"topic" binding:"max=200"`
}

type WordWithMeaning struct {
	Word    string `json:"word" binding:"max=120"`
	Meaning string `json:"meaning" binding:"max=300"`
	Context string `json:"context,omitempty" binding:"max=1000"`
}

type GenerateCohesiveTextRequest struct {
	Words     []string          `json:"words" binding:"max=30"`
	Items     []WordWithMeaning `json:"items" binding:"max=30"`
	Language  string            `json:"language" binding:"required,max=64"`
	MixedMode bool              `json:"mixedMode"`
	BaseText  string            `json:"baseText" binding:"max=8000"`
}

type DeepSeekRequest struct {
	Model		string			`json:"model"`
	Messages	[]DeepSeekMessage	`json:"messages"`
	MaxTokens	int			`json:"max_tokens"`
	Temperature	float64			`json:"temperature"`
	TopP		float64			`json:"top_p,omitempty"`
}

type DeepSeekMessage struct {
	Role	string	`json:"role"`
	Content	string	`json:"content"`
}

// DeepSeekUsage holds token accounting returned by OpenAI-compatible LLM APIs.
type DeepSeekUsage struct {
	PromptTokens     int `json:"prompt_tokens"`
	CompletionTokens int `json:"completion_tokens"`
	TotalTokens      int `json:"total_tokens"`
}

type DeepSeekResponse struct {
	Choices []DeepSeekChoice `json:"choices"`
	Usage   *DeepSeekUsage   `json:"usage,omitempty"`
}

type DeepSeekChoice struct {
	Message DeepSeekMessage `json:"message"`
}

type SessionSummaryRequest struct {
	Items            []WordWithMeaning `json:"items" binding:"required,min=1,max=30"`
	LearningLanguage string            `json:"learningLanguage" binding:"required,max=64"`
	FluentLanguage   string            `json:"fluentLanguage" binding:"required,max=64"`
}

type SessionSummaryResponse struct {
	OriginalStory	string		`json:"originalStory"`
	FluentStory	string		`json:"fluentStory"`
	Questions	[]string	`json:"questions"`
}

type PracticeExercisesRequest struct {
	Items            []WordWithMeaning `json:"items" binding:"required,min=1,max=20"`
	LearningLanguage string            `json:"learningLanguage" binding:"max=64"`
	FluentLanguage   string            `json:"fluentLanguage" binding:"max=64"`
	ExerciseTypes    []string          `json:"exerciseTypes" binding:"max=10"`
}

type PracticeExercise struct {
	ID              string   `json:"id"`
	Type            string   `json:"type"` // "gap_fill" | "paraphrase"
	TargetWord      string   `json:"target_word"`
	Prompt          string   `json:"prompt"`
	SentenceBefore  string   `json:"sentence_before,omitempty"`
	SentenceAfter   string   `json:"sentence_after,omitempty"`
	Hint            string   `json:"hint"`
	Options         []string `json:"options,omitempty"`
	AcceptedAnswers []string `json:"accepted_answers"`
	Explanation     string   `json:"explanation"`
}

type PracticeExercisesResponse struct {
	Exercises []PracticeExercise `json:"exercises"`
}

// EvaluateSentenceTargetWord represents a single target word/phrase to verify in a learner sentence.
type EvaluateSentenceTargetWord struct {
	Word    string `json:"word" binding:"required"`
	Meaning string `json:"meaning"`
	Context string `json:"context,omitempty"`
}

type EvaluateSentenceRequest struct {
	PracticeStep     string                       `json:"practiceStep,omitempty" binding:"omitempty,oneof=dialogue independent"`
	PartnerLine      string                       `json:"partnerLine,omitempty" binding:"max=500"`
	Word             string                       `json:"word" binding:"max=120"`
	Meaning          string                       `json:"meaning" binding:"max=300"`
	Words            []EvaluateSentenceTargetWord `json:"words,omitempty"`
	Sentence         string                       `json:"sentence" binding:"required,max=1000"`
	LearningLanguage string                       `json:"learningLanguage" binding:"max=64"`
	FluentLanguage   string                       `json:"fluentLanguage,omitempty" binding:"max=64"`
}

// EvaluateSentenceWordCheck captures per-word presence and accuracy feedback from AI evaluation.
type EvaluateSentenceWordCheck struct {
	Word     string `json:"word"`
	Note     string `json:"note,omitempty"`
	Used     bool   `json:"used"`
	Accurate bool   `json:"accurate"`
}

type EvaluateSentenceResponse struct {
	PartnerReply    string                      `json:"partner_reply,omitempty"`
	IsCorrect       bool                        `json:"is_correct"`
	Status          string                      `json:"status"` // "native" | "natural" | "minor_issues" | "incorrect"
	Feedback        string                      `json:"feedback"`
	ImprovedVersion string                      `json:"improved_version,omitempty"`
	MissingWords    []string                    `json:"missing_words,omitempty"`
	WordChecks      []EvaluateSentenceWordCheck `json:"word_checks,omitempty"`
}

type AnalyzeGrammarRequest struct {
	Sentence         string `json:"sentence" binding:"required,max=1000"`
	ExtendedContext  string `json:"extendedContext,omitempty" binding:"max=2000"`
	RuleHint         string `json:"ruleHint" binding:"max=200"`
	LearningLanguage string `json:"learningLanguage" binding:"max=64"`
	FluentLanguage   string `json:"fluentLanguage" binding:"max=64"`
}

type AnalyzeGrammarResponse struct {
	RuleName           string           `json:"ruleName"`
	StructureTag       string           `json:"structureTag"`
	CefrLevel          string           `json:"cefrLevel"`
	Formula            string           `json:"formula"`
	Explanation        string           `json:"explanation"`
	NativeExplanation  string           `json:"nativeExplanation,omitempty"`
	HighlightedSegment string           `json:"highlightedSegment"`
	Exercise           PracticeExercise `json:"exercise"`
}

type PhraseItem struct {
	ID   int64  `json:"id"`
	Text string `json:"text"`
}

type CategorizeBatchRequest struct {
	Limit int `json:"limit"`
}

type CategorizeBatchResponse struct {
	Processed   int  `json:"processed"`
	Remaining   int  `json:"remaining"`
	Total       int  `json:"total"`
	Categorized int  `json:"categorized"`
	IsComplete  bool `json:"isComplete"`
}

// SyncReviewRequest identifies one answer and the card version it was based on.
type SyncReviewRequest struct {
	ExpectedReviews *int      `json:"expectedReviews" binding:"required,gte=0,lte=2147483646"`
	Rating          string    `json:"rating" binding:"required,oneof=forgot remember"`
	ReviewID        uuid.UUID `json:"reviewId" binding:"required"`
	ResponseTimeMs  int       `json:"responseTimeMs" binding:"required,gt=0,lte=2147483647"`
}

// ReviewReceipt records the outcome of an accepted answer for safe retries.
type ReviewReceipt struct {
	LearningDue     *time.Time `json:"learningDue,omitempty"`
	ReviewID        uuid.UUID  `json:"reviewId"`
	TotalReviews    int        `json:"totalReviews"`
	RepeatInSession bool       `json:"repeatInSession"`
}

package dto

type QuestionTask struct {
	Action       string           `json:"action" binding:"required,oneof=review replace"`
	Question     string           `json:"question" binding:"required,max=1000"`
	Options      []string         `json:"options" binding:"min=2,max=8,dive,required,max=500"`
	CorrectIndex *int             `json:"correct_index" binding:"required"`
	Subtitles    []SubtitleCueDTO `json:"subtitles" binding:"min=1,max=90"`
	Level        string           `json:"level" binding:"required,oneof=A1 A2 B1 B2 C1 C2"`
	Focus        string           `json:"focus" binding:"max=240"`
	Exclude      []string         `json:"exclude" binding:"max=50,dive,max=1000"`
}

type QuestionResultDTO struct {
	Status      string          `json:"status"`
	Evidence    *LessonCueRef   `json:"evidence,omitempty"`
	Replacement *LessonQuestion `json:"replacement,omitempty"`
}

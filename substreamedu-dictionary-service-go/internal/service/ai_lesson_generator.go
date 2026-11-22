package service

import (
	"fmt"
	"regexp"
	"strings"
	"unicode"

	"github.com/substreamedu/substreamedu-dictionary-service/internal/dto"
)

var (
	lessonFileExtRegex    = regexp.MustCompile(`(?i)\.(srt|vtt|mp4|mkv|avi|mov|wmv|flv|webm|sub|ass)$`)
	lessonReleaseTagRegex = regexp.MustCompile(`(?i)\b(1080p|720p|2160p|480p|4k|bluray|brrip|webrip|web-dl|hdrip|dvdrip|x264|x265|h264|h265|hevc|aac|ac3|dts|proper|repack|yify|yts|rarbg)\b.*$`)
	lessonMultiSpaceRegex = regexp.MustCompile(`\s+`)
)

// SanitizeLessonTitle cleans raw filenames, release tags, and strips blob:/http: URLs
// so that technical identifiers never leak into user-facing Lesson Studio fields.
func SanitizeLessonTitle(raw string) string {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" {
		return "Video English Immersion Lesson"
	}
	lower := strings.ToLower(trimmed)
	if strings.HasPrefix(lower, "blob:") || strings.HasPrefix(lower, "http://") || strings.HasPrefix(lower, "https://") || strings.HasPrefix(lower, "data:") {
		return "Video English Immersion Lesson"
	}

	cleaned := lessonFileExtRegex.ReplaceAllString(trimmed, "")
	cleaned = strings.NewReplacer(".", " ", "_", " ", "-", " ").Replace(cleaned)
	cleaned = lessonReleaseTagRegex.ReplaceAllString(cleaned, "")
	cleaned = lessonMultiSpaceRegex.ReplaceAllString(cleaned, " ")
	cleaned = strings.TrimSpace(cleaned)
	if cleaned == "" || len(cleaned) < 2 {
		return "Video English Immersion Lesson"
	}
	return cleaned
}

// SampleSubtitlesEvenly selects up to maxCues substantive cues distributed evenly across the entire video timeline.
func SampleSubtitlesEvenly(subtitles []dto.SubtitleCueDTO, maxCues int) []dto.SubtitleCueDTO {
	if len(subtitles) == 0 || maxCues <= 0 {
		return nil
	}
	filtered := make([]dto.SubtitleCueDTO, 0, len(subtitles))
	for _, cue := range subtitles {
		txt := strings.TrimSpace(cue.Text)
		if len(txt) >= 12 {
			filtered = append(filtered, cue)
		}
	}
	if len(filtered) == 0 {
		filtered = subtitles
	}
	if len(filtered) <= maxCues {
		return filtered
	}

	result := make([]dto.SubtitleCueDTO, 0, maxCues)
	step := float64(len(filtered)-1) / float64(maxCues-1)
	lastIdx := -1
	for i := 0; i < maxCues; i++ {
		idx := int(float64(i)*step + 0.5)
		if idx >= len(filtered) {
			idx = len(filtered) - 1
		}
		if idx != lastIdx {
			result = append(result, filtered[idx])
			lastIdx = idx
		}
	}
	return result
}

type curatedLexeme struct {
	Definition string
	CEFR       string
}

var curatedLessonLexicon = map[string]curatedLexeme{
	"soulmate":       {Definition: "A person ideally suited to another as a close friend or romantic partner.", CEFR: "B2"},
	"believing":      {Definition: "Accepting that something is true or holding a firm conviction about life.", CEFR: "B1"},
	"believe":        {Definition: "To feel sure of the truth or value of something.", CEFR: "A2"},
	"independent":    {Definition: "Free from outside control; self-reliant and able to act on one's own.", CEFR: "B1"},
	"expectations":   {Definition: "Strong beliefs about how someone should behave or how something will happen.", CEFR: "B2"},
	"expectation":    {Definition: "A belief that something will happen or is likely to be achieved.", CEFR: "B2"},
	"expected":       {Definition: "Regarded as likely to happen; anticipated in advance.", CEFR: "B1"},
	"honestly":       {Definition: "Used to emphasize the sincerity and frankness of a statement.", CEFR: "B1"},
	"truly":          {Definition: "In a truthful way; genuinely or to the fullest degree.", CEFR: "B1"},
	"completely":     {Definition: "Totally; utterly; to the greatest possible extent.", CEFR: "B1"},
	"subconscious":   {Definition: "Concerning the part of the mind of which one is not fully aware but which influences actions and feelings.", CEFR: "C1"},
	"resilient":      {Definition: "Able to withstand or recover quickly from difficult conditions.", CEFR: "C1"},
	"parasite":       {Definition: "Something that lives off or persists inside a host at its expense.", CEFR: "B2"},
	"architecture":   {Definition: "The art, science, and style of designing and constructing buildings or systems.", CEFR: "B1"},
	"agreement":      {Definition: "A negotiated arrangement or shared understanding between parties.", CEFR: "B1"},
	"overloaded":     {Definition: "Burdened with too much demand, traffic, or work beyond normal capacity.", CEFR: "B2"},
	"perspective":    {Definition: "A particular attitude towards or way of regarding something; a point of view.", CEFR: "B2"},
	"clarification":  {Definition: "The action of making a statement or situation less confused and more comprehensible.", CEFR: "B2"},
	"nuance":         {Definition: "A subtle difference in or shade of meaning, expression, or sound.", CEFR: "C1"},
	"relationship":   {Definition: "The way in which two or more people are connected and behave toward each other.", CEFR: "B1"},
	"conversation":   {Definition: "An informal talk involving two or more people exchanging ideas and news.", CEFR: "A2"},
	"opportunity":    {Definition: "A set of circumstances that makes it possible to do something valuable.", CEFR: "B1"},
	"responsibility": {Definition: "The state or fact of being accountable for something within one's power.", CEFR: "B2"},
	"unfortunately":  {Definition: "Used to express regret that something sad or disappointing has happened.", CEFR: "B1"},
	"immediately":    {Definition: "At once; instantly; without any delay.", CEFR: "B1"},
	"experience":     {Definition: "Practical contact with and observation of facts or events over time.", CEFR: "B1"},
	"understand":     {Definition: "To perceive the intended meaning, cause, or significance of something.", CEFR: "A2"},
	"impossible":     {Definition: "Not able to occur, exist, or be done under the given circumstances.", CEFR: "B1"},
	"comfortable":    {Definition: "Providing physical ease and relaxation, or feeling free from stress.", CEFR: "B1"},
	"appreciate":     {Definition: "To recognize the full worth of something or feel grateful for it.", CEFR: "B1"},
	"confidence":     {Definition: "A feeling of self-assurance arising from an appreciation of one's abilities.", CEFR: "B2"},
	"consequence":    {Definition: "A result or effect of an action or condition, often an unwelcome one.", CEFR: "B2"},
	"impression":     {Definition: "An idea, feeling, or opinion about something or someone formed without conscious thought.", CEFR: "B2"},
	"imagination":    {Definition: "The faculty or action of forming new ideas, images, or concepts in the mind.", CEFR: "B1"},
	"realize":        {Definition: "To become fully aware of something as a fact; to understand clearly.", CEFR: "B1"},
	"realized":       {Definition: "Became fully aware of a fact or understood a situation clearly.", CEFR: "B1"},
	"destiny":        {Definition: "The events that will necessarily happen to a particular person in the future; fate.", CEFR: "B2"},
	"coincidence":    {Definition: "A remarkable concurrence of events or circumstances without apparent causal connection.", CEFR: "B2"},
}

var lessonStopWords = map[string]bool{
	"the": true, "and": true, "for": true, "that": true, "this": true, "with": true,
	"from": true, "have": true, "were": true, "will": true, "been": true, "there": true,
	"what": true, "when": true, "where": true, "which": true, "about": true, "their": true,
	"would": true, "could": true, "should": true, "they": true, "your": true, "some": true,
	"these": true, "those": true, "other": true, "into": true, "after": true, "before": true,
	"under": true, "again": true, "further": true, "then": true, "once": true, "here": true,
	"very": true, "just": true, "only": true, "also": true, "back": true, "even": true,
	"still": true, "way": true, "well": true, "because": true, "while": true, "until": true,
	"since": true, "though": true, "although": true, "every": true, "never": true, "always": true,
	"often": true, "maybe": true, "really": true, "thing": true, "things": true, "something": true,
	"anything": true, "nothing": true, "everything": true, "someone": true, "anyone": true,
	"everyone": true, "nobody": true, "people": true, "person": true, "place": true, "times": true,
	"years": true, "today": true, "night": true, "morning": true, "right": true, "wrong": true,
	"story": true, "meets": true, "going": true, "doing": true, "being": true, "having": true,
	"making": true, "saying": true, "getting": true, "coming": true, "looking": true, "taking": true,
	"think": true, "thought": true, "know": true, "knew": true, "known": true, "want": true,
	"wanted": true, "need": true, "needed": true, "like": true, "liked": true, "look": true,
	"looked": true, "make": true, "made": true, "take": true, "taken": true, "come": true,
	"came": true, "give": true, "given": true, "tell": true, "told": true, "work": true,
	"first": true, "second": true, "third": true, "little": true, "great": true, "small": true,
	"large": true, "young": true, "woman": true, "women": true, "child": true, "children": true,
	"world": true, "house": true, "water": true, "money": true, "point": true, "start": true,
	"started": true, "asked": true, "called": true, "tried": true, "heard": true, "found": true,
}

func isLikelyProperNoun(rawToken string, tokenIndex int, prevRawToken string) bool {
	trimmed := strings.TrimLeft(rawToken, "\"'([")
	if trimmed == "" {
		return false
	}
	runes := []rune(trimmed)
	if !unicode.IsUpper(runes[0]) {
		return false
	}
	// If the entire token is uppercase (e.g., SHOUTING in subtitles), treat carefully
	allUpper := true
	for _, r := range runes {
		if unicode.IsLetter(r) && !unicode.IsUpper(r) {
			allUpper = false
			break
		}
	}
	if allUpper && len(runes) > 2 {
		return true
	}

	if tokenIndex == 0 {
		return false
	}
	prevTrimmed := strings.TrimSpace(prevRawToken)
	if strings.HasSuffix(prevTrimmed, ".") || strings.HasSuffix(prevTrimmed, "!") || strings.HasSuffix(prevTrimmed, "?") || strings.HasSuffix(prevTrimmed, "\"") {
		return false
	}
	return true
}

func cleanAlphaWord(raw string) string {
	trimmed := strings.Trim(raw, ",.?!\"'`:;()[]{}-—…")
	lower := strings.ToLower(trimmed)
	for _, r := range lower {
		if r < 'a' || r > 'z' {
			return ""
		}
	}
	return lower
}

func buildDescriptiveDefinition(word, cueText, level string) (string, string) {
	if entry, ok := curatedLessonLexicon[word]; ok {
		return entry.Definition, entry.CEFR
	}

	cefr := level
	if cefr == "" {
		cefr = "B1"
	}

	switch {
	case strings.HasSuffix(word, "ly") && len(word) > 5:
		base := strings.TrimSuffix(word, "ly")
		return fmt.Sprintf("Adverb of manner ('%s'): describes how an action or state occurs (%s + -ly).", word, base), cefr
	case strings.HasSuffix(word, "tion") || strings.HasSuffix(word, "sion"):
		return fmt.Sprintf("Abstract noun ('%s'): denotes a process, state, or concept discussed in the scene.", word), "B2"
	case strings.HasSuffix(word, "ment") && len(word) > 6:
		return fmt.Sprintf("Noun ('%s'): refers to an action, outcome, or formal condition in context.", word), "B1"
	case strings.HasSuffix(word, "ness") && len(word) > 6:
		base := strings.TrimSuffix(word, "ness")
		return fmt.Sprintf("Noun ('%s'): the quality, state, or condition of being %s.", word, base), "B1"
	case strings.HasSuffix(word, "able") || strings.HasSuffix(word, "ible"):
		return fmt.Sprintf("Adjective ('%s'): capable of or characterized by the quality described in the dialogue.", word), "B2"
	case strings.HasSuffix(word, "ful") || strings.HasSuffix(word, "less") || strings.HasSuffix(word, "ous") || strings.HasSuffix(word, "ive"):
		return fmt.Sprintf("Descriptive adjective ('%s'): characterizes a person, idea, or situation in the scene.", word), "B1"
	case strings.HasSuffix(word, "ing") && len(word) > 6:
		return fmt.Sprintf("Gerund / active participle ('%s'): expresses an ongoing action or attitude in the speaker's statement.", word), cefr
	case strings.HasSuffix(word, "ed") && len(word) > 6:
		return fmt.Sprintf("Past verb / participial form ('%s'): describes a completed action or state in the narrative.", word), cefr
	default:
		if len(word) >= 9 {
			cefr = "B2"
		}
		return fmt.Sprintf("Content vocabulary ('%s') used in the dialogue: \"%s\"", word, truncateSentence(cueText, 80)), cefr
	}
}

func truncateSentence(s string, maxLen int) string {
	s = strings.TrimSpace(s)
	if len(s) <= maxLen {
		return s
	}
	return strings.TrimSpace(s[:maxLen-3]) + "..."
}

func extractLessonVocabulary(subtitles []dto.SubtitleCueDTO, level string) []dto.LessonVocabularyItem {
	sampled := SampleSubtitlesEvenly(subtitles, 100)
	vocabList := make([]dto.LessonVocabularyItem, 0, 6)
	seenWords := make(map[string]bool)

	// Pass 1: Match curated high-value lexicon items across the sampled subtitles
	for _, cue := range sampled {
		rawTokens := strings.Fields(cue.Text)
		for idx, rawTok := range rawTokens {
			prevTok := ""
			if idx > 0 {
				prevTok = rawTokens[idx-1]
			}
			if isLikelyProperNoun(rawTok, idx, prevTok) {
				continue
			}
			w := cleanAlphaWord(rawTok)
			if w == "" || seenWords[w] {
				continue
			}
			if entry, ok := curatedLessonLexicon[w]; ok {
				seenWords[w] = true
				vocabList = append(vocabList, dto.LessonVocabularyItem{
					Word:         w,
					Definition:   entry.Definition,
					Context:      strings.TrimSpace(cue.Text),
					TimestampSec: cue.Start,
					CEFR:         entry.CEFR,
				})
				if len(vocabList) >= 6 {
					return vocabList
				}
			}
		}
	}

	// Pass 2: Pick content words (len >= 6, not proper nouns, not stopwords) across the video
	for _, cue := range sampled {
		rawTokens := strings.Fields(cue.Text)
		for idx, rawTok := range rawTokens {
			prevTok := ""
			if idx > 0 {
				prevTok = rawTokens[idx-1]
			}
			if isLikelyProperNoun(rawTok, idx, prevTok) {
				continue
			}
			w := cleanAlphaWord(rawTok)
			if len(w) < 6 || lessonStopWords[w] || seenWords[w] {
				continue
			}
			seenWords[w] = true
			def, cefr := buildDescriptiveDefinition(w, cue.Text, level)
			vocabList = append(vocabList, dto.LessonVocabularyItem{
				Word:         w,
				Definition:   def,
				Context:      strings.TrimSpace(cue.Text),
				TimestampSec: cue.Start,
				CEFR:         cefr,
			})
			if len(vocabList) >= 6 {
				return vocabList
			}
		}
	}

	return vocabList
}

type grammarDetectorSpec struct {
	Pattern string
	Rule    string
	Regex   *regexp.Regexp
}

var lessonGrammarSpecs = []grammarDetectorSpec{
	{
		Pattern: "Modal Perfect (Past Deduction, Regret & Criticism)",
		Rule:    "Use 'should / could / must / would (+ not) + have + past participle (V3)' to evaluate, deduce, or reflect on past actions.",
		Regex:   regexp.MustCompile(`(?i)\b((?:should|shouldn't|could|couldn't|must|mustn't|might|would|wouldn't|can't)(?:\s+not)?\s+have\s+(?:been\s+[a-z]{3,}ing|[a-z]{3,}))\b`),
	},
	{
		Pattern: "Conditional Clauses (Hypothetical & Real Consequences)",
		Rule:    "Conditional clauses with 'if' connect a condition with its probable or hypothetical result across time frames.",
		Regex:   regexp.MustCompile(`(?i)\b(if\s+(?:i|you|he|she|it|we|they)\s+[a-z']+(?:\s+[a-z']+)?)\b`),
	},
	{
		Pattern: "Concession & Contrast Linkers",
		Rule:    "Use 'even though', 'although', or 'despite' to introduce a contrasting circumstance that makes the main clause surprising.",
		Regex:   regexp.MustCompile(`(?i)\b(even\s+though|although|despite\s+the\s+fact)\b`),
	},
	{
		Pattern: "Passive Voice & Perfect Passive",
		Rule:    "Use 'be / have been / had been + past participle (V3)' to shift focus onto the recipient or outcome of the action.",
		Regex:   regexp.MustCompile(`(?i)\b((?:has|have|had)\s+been\s+[a-z]{3,}ed|(?:was|were|is|are)\s+being\s+[a-z]{3,}ed)\b`),
	},
	{
		Pattern: "Gerunds & Participial Clauses (-ing Complements)",
		Rule:    "Use '-ing' forms after prepositions, phrasal verbs (e.g. 'grew up believing', 'enjoyed working'), or as participial clauses.",
		Regex:   regexp.MustCompile(`(?i)\b((?:grew\s+up|enjoyed|kept|started|stopped|without|before|after)\s+[a-z]{4,}ing)\b`),
	},
	{
		Pattern: "Infinitive of Purpose & Complement ('to + base verb')",
		Rule:    "Use 'to + base verb' after adjectives, nouns, or main verbs to express purpose, intention, or future orientation.",
		Regex:   regexp.MustCompile(`(?i)\b((?:need|needs|needed|want|wanted|going|used|supposed|expected|able)\s+to\s+[a-z]{3,})\b`),
	},
}

func extractLessonGrammarFocus(subtitles []dto.SubtitleCueDTO) []dto.LessonGrammarPoint {
	sampled := SampleSubtitlesEvenly(subtitles, 120)

	for _, spec := range lessonGrammarSpecs {
		for _, cue := range sampled {
			sentence := strings.TrimSpace(cue.Text)
			if len(sentence) < 18 {
				continue
			}
			loc := spec.Regex.FindStringIndex(sentence)
			if loc != nil {
				matchedPhrase := strings.TrimSpace(sentence[loc[0]:loc[1]])
				gapFill := strings.TrimSpace(sentence[:loc[0]] + "___" + sentence[loc[1]:])
				return []dto.LessonGrammarPoint{
					{
						Pattern:          spec.Pattern,
						Rule:             spec.Rule,
						ExampleFromVideo: sentence,
						ExerciseGapFill:  gapFill,
						ExerciseAnswer:   matchedPhrase,
					},
				}
			}
		}
	}

	// Fallback if no regex pattern matched: build an authentic gap-fill from the richest subtitle sentence
	for _, cue := range sampled {
		sentence := strings.TrimSpace(cue.Text)
		words := strings.Fields(sentence)
		if len(words) >= 6 {
			targetIdx := len(words) / 2
			answer := strings.Trim(words[targetIdx], ",.?!\"';:")
			if len(answer) >= 3 {
				wordsCopy := make([]string, len(words))
				copy(wordsCopy, words)
				wordsCopy[targetIdx] = "___"
				return []dto.LessonGrammarPoint{
					{
						Pattern:          "Sentence Structure & Contextual Collocation",
						Rule:             "Pay attention to how verbs, modifiers, and complements combine naturally in spoken English dialogue.",
						ExampleFromVideo: sentence,
						ExerciseGapFill:  strings.Join(wordsCopy, " "),
						ExerciseAnswer:   answer,
					},
				}
			}
		}
	}

	return []dto.LessonGrammarPoint{
		{
			Pattern:          "Contextual Discourse & Clause Linkers",
			Rule:             "Use connecting adverbs and subordinating conjunctions to link causes, contrasts, and narrative events naturally.",
			ExampleFromVideo: "She wanted to understand the speaker clearly, so she paused and reviewed the subtitle cue.",
			ExerciseGapFill:  "She wanted to understand the speaker clearly, ___ she paused and reviewed the subtitle cue.",
			ExerciseAnswer:   "so",
		},
	}
}

func formatCueTimestamp(sec float64) string {
	total := int(sec)
	if total < 0 {
		total = 0
	}
	mins := total / 60
	secs := total % 60
	return fmt.Sprintf("%02d:%02d", mins, secs)
}

func buildComprehensionQuestions(title string, subtitles []dto.SubtitleCueDTO, vocab []dto.LessonVocabularyItem) []dto.LessonQuestion {
	sampled := SampleSubtitlesEvenly(subtitles, 30)
	if len(sampled) == 0 {
		return []dto.LessonQuestion{
			{
				Question:     fmt.Sprintf("What is the primary learning goal of studying \"%s\" with interactive subtitles?", title),
				Type:         "multiple-choice",
				Options:      []string{"Understanding authentic vocabulary and grammar in natural context", "Memorizing isolated word lists without context", "Skipping spoken dialogue entirely", "Ignoring pronunciation and rhythm"},
				CorrectIndex: 0,
				Explanation:  "Learning vocabulary and grammar directly from authentic dialogue anchors meaning in real context.",
			},
		}
	}

	questions := make([]dto.LessonQuestion, 0, 3)

	// Question 1: Grounded in an actual vocabulary item and its context sentence
	if len(vocab) > 0 && vocab[0].Context != "" {
		v := vocab[0]
		ts := formatCueTimestamp(v.TimestampSec)
		distractors := []string{
			"A technical instruction unrelated to the speakers' situation",
			"A formal apology for arriving late to a business meeting",
			"A weather forecast warning about an upcoming storm",
		}
		questions = append(questions, dto.LessonQuestion{
			Question: fmt.Sprintf("At %s, the dialogue states: \"%s\" — how is the word \"%s\" used here?", ts, truncateSentence(v.Context, 95), v.Word),
			Type:     "multiple-choice",
			Options: []string{
				v.Definition,
				distractors[0],
				distractors[1],
				distractors[2],
			},
			CorrectIndex: 0,
			Explanation:  fmt.Sprintf("In this scene (%s), \"%s\" means: %s", ts, v.Word, v.Definition),
		})
	}

	// Question 2: True/False grounded in a middle scene from the transcript
	midCue := sampled[len(sampled)/2]
	midTs := formatCueTimestamp(midCue.Start)
	questions = append(questions, dto.LessonQuestion{
		Question:     fmt.Sprintf("True or False: At %s in the video, the speaker says \"%s\"", midTs, truncateSentence(midCue.Text, 100)),
		Type:         "true-false",
		Options:      []string{"True", "False"},
		CorrectIndex: 0,
		Explanation:  fmt.Sprintf("This exact line appears in the transcript at %s.", midTs),
	})

	// Question 3: Multiple-choice comparing actual dialogue cues from the transcript
	lastCue := sampled[len(sampled)-1]
	lastTs := formatCueTimestamp(lastCue.Start)
	questions = append(questions, dto.LessonQuestion{
		Question: fmt.Sprintf("Which statement is directly expressed in the dialogue around %s?", lastTs),
		Type:     "multiple-choice",
		Options: []string{
			truncateSentence(lastCue.Text, 90),
			"The speakers decide to cancel the entire project and leave the country immediately.",
			"A narrator explains the mathematical formula behind quantum mechanics.",
			"The characters agree that silence is better than speaking any language.",
		},
		CorrectIndex: 0,
		Explanation:  fmt.Sprintf("At %s, the transcript directly records: \"%s\"", lastTs, truncateSentence(lastCue.Text, 110)),
	})

	return questions
}

func (s *AIService) generateAlgorithmicLessonPlan(req dto.GenerateLessonRequest) *dto.LessonPlan {
	level := strings.TrimSpace(req.TargetLevel)
	if level == "" {
		level = "B1"
	}
	title := SanitizeLessonTitle(req.Title)

	vocabList := extractLessonVocabulary(req.Subtitles, level)
	if len(vocabList) == 0 {
		vocabList = []dto.LessonVocabularyItem{
			{
				Word:         "perspective",
				Definition:   "A particular attitude towards or way of regarding something; a point of view.",
				Context:      "Examining key points from different perspectives.",
				TimestampSec: 10.0,
				CEFR:         level,
			},
			{
				Word:         "clarification",
				Definition:   "The action of making a statement or situation less confused and more comprehensible.",
				Context:      "Seeking clarification on key dialogue lines.",
				TimestampSec: 25.0,
				CEFR:         level,
			},
			{
				Word:         "nuance",
				Definition:   "A subtle difference in or shade of meaning, expression, or sound.",
				Context:      "Notice the cultural nuance in the phrasing.",
				TimestampSec: 45.0,
				CEFR:         level,
			},
		}
	}

	vocabWordsPreview := make([]string, 0, 3)
	for i := 0; i < len(vocabList) && i < 3; i++ {
		vocabWordsPreview = append(vocabWordsPreview, vocabList[i].Word)
	}
	vocabSummary := strings.Join(vocabWordsPreview, ", ")

	grammarFocus := extractLessonGrammarFocus(req.Subtitles)
	questions := buildComprehensionQuestions(title, req.Subtitles, vocabList)

	firstPromptQuote := title
	if len(req.Subtitles) > 0 && strings.TrimSpace(req.Subtitles[0].Text) != "" {
		firstPromptQuote = truncateSentence(req.Subtitles[0].Text, 85)
	}

	return &dto.LessonPlan{
		Title:            title,
		Level:            level,
		EstimatedTimeMin: 45,
		Summary:          fmt.Sprintf("CEFR %s lesson based on \"%s\", focusing on contextual vocabulary (%s), grammar in authentic dialogue, and listening comprehension.", level, title, vocabSummary),
		Vocabulary:       vocabList,
		ComprehensionQuestions: questions,
		GrammarFocus:     grammarFocus,
		SpeakingPrompts: []string{
			fmt.Sprintf("Consider the line \"%s\" from \"%s\". Do you agree with the speaker's point of view? Why or why not?", firstPromptQuote, title),
			fmt.Sprintf("Use at least two target words (%s) to describe a real situation or conversation from your own life.", vocabSummary),
			"Which moment or statement in this video stood out to you the most, and how would you react in that situation?",
		},
		HomeworkIdea: fmt.Sprintf("Write a 4-5 sentence reflection or record a 60-second voice note about \"%s\" using at least 3 target vocabulary words (%s).", title, vocabSummary),
	}
}

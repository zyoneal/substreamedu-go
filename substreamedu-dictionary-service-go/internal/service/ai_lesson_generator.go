package service

import (
	"fmt"
	"math"
	"regexp"
	"strings"
	"unicode"
	"unicode/utf8"

	"github.com/substreamedu/substreamedu-dictionary-service/internal/dto"
)

var (
	lessonFileExtRegex    = regexp.MustCompile(`(?i)\.(srt|vtt|mp4|mkv|avi|mov|wmv|flv|webm|sub|ass)$`)
	lessonReleaseTagRegex = regexp.MustCompile(`(?i)\b(1080p|720p|2160p|480p|4k|bluray|brrip|webrip|web-dl|hdrip|dvdrip|x264|x265|h264|h265|hevc|aac|ac3|dts|proper|repack|yify|yts|rarbg)\b.*$`)
	lessonMultiSpaceRegex = regexp.MustCompile(`\s+`)
	cueTimestampRegex     = regexp.MustCompile(`\b(\d{1,2}):(\d{2})\b`)
	quotedSnippetRegex    = regexp.MustCompile(`"([^"]{4,})"`)
)

type indexedSubtitleCue struct {
	Text     string
	NormText string
	Index    int
	Start    float64
	End      float64
}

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
	indexed := sampleIndexedSubtitlesEvenly(subtitles, maxCues)
	if len(indexed) == 0 {
		return nil
	}
	out := make([]dto.SubtitleCueDTO, 0, len(indexed))
	for _, c := range indexed {
		out = append(out, dto.SubtitleCueDTO{Start: c.Start, End: c.End, Text: c.Text})
	}
	return out
}

func buildIndexedCues(subtitles []dto.SubtitleCueDTO) []indexedSubtitleCue {
	if len(subtitles) == 0 {
		return nil
	}
	out := make([]indexedSubtitleCue, 0, len(subtitles))
	for idx, cue := range subtitles {
		txt := strings.TrimSpace(cue.Text)
		if txt == "" {
			continue
		}
		end := cue.End
		if end < cue.Start {
			end = cue.Start
		}
		out = append(out, indexedSubtitleCue{
			Index:    idx,
			Start:    cue.Start,
			End:      end,
			Text:     txt,
			NormText: strings.ToLower(lessonMultiSpaceRegex.ReplaceAllString(txt, " ")),
		})
	}
	return out
}

func sampleIndexedSubtitlesEvenly(subtitles []dto.SubtitleCueDTO, maxCues int) []indexedSubtitleCue {
	if len(subtitles) == 0 || maxCues <= 0 {
		return nil
	}
	all := buildIndexedCues(subtitles)
	if len(all) == 0 {
		return nil
	}

	// Deduplicate repeated lines while preserving earliest cue index and timestamp.
	dedupSubstantive := make([]indexedSubtitleCue, 0, len(all))
	dedupAll := make([]indexedSubtitleCue, 0, len(all))
	seenNorm := make(map[string]bool, len(all))
	for _, cue := range all {
		if seenNorm[cue.NormText] {
			continue
		}
		seenNorm[cue.NormText] = true
		dedupAll = append(dedupAll, cue)
		if utf8.RuneCountInString(cue.Text) >= 12 {
			dedupSubstantive = append(dedupSubstantive, cue)
		}
	}

	pool := dedupSubstantive
	if len(pool) == 0 {
		pool = dedupAll
	}
	if len(pool) <= maxCues {
		return pool
	}

	result := make([]indexedSubtitleCue, 0, maxCues)
	step := float64(len(pool)-1) / float64(maxCues-1)
	lastIdx := -1
	for i := 0; i < maxCues; i++ {
		idx := int(float64(i)*step + 0.5)
		if idx >= len(pool) {
			idx = len(pool) - 1
		}
		if idx != lastIdx {
			result = append(result, pool[idx])
			lastIdx = idx
		}
	}
	return result
}

func cueToRef(c indexedSubtitleCue) *dto.LessonCueRef {
	return &dto.LessonCueRef{
		CueIndex: c.Index,
		StartSec: c.Start,
		EndSec:   c.End,
		Quote:    c.Text,
	}
}

var irregularLessonWordforms = map[string]string{
	"was": "be", "were": "be", "been": "be", "am": "be", "is": "be", "are": "be",
	"went": "go", "gone": "go",
	"had": "have", "has": "have",
	"did": "do", "does": "do", "done": "do",
	"told": "tell", "met": "meet", "grew": "grow", "grown": "grow",
	"said": "say", "took": "take", "taken": "take",
	"made": "make", "came": "come", "found": "find",
	"gave": "give", "given": "give", "thought": "think",
	"knew": "know", "known": "know", "saw": "see", "seen": "see",
	"felt": "feel", "kept": "keep", "left": "leave",
	"brought": "bring", "wrote": "write", "written": "write",
	"understood": "understand", "ran": "run",
	"spoke": "speak", "spoken": "speak",
	"broke": "break", "broken": "break",
	"chose": "choose", "chosen": "choose",
	"drove": "drive", "driven": "drive",
	"ate": "eat", "eaten": "eat",
	"fell": "fall", "fallen": "fall",
	"forgot": "forget", "forgotten": "forget",
	"children": "child", "men": "man", "women": "woman",
	"better": "good", "best": "good", "worse": "bad", "worst": "bad",
}

func isASCIIAlpha(s string) bool {
	for i := 0; i < len(s); i++ {
		if s[i] < 'a' || s[i] > 'z' {
			return false
		}
	}
	return len(s) > 0
}

func stemWordform(w string) string {
	w = strings.ToLower(strings.TrimSpace(w))
	if w == "" {
		return ""
	}
	if base, ok := irregularLessonWordforms[w]; ok {
		return base
	}
	if !isASCIIAlpha(w) {
		return w
	}
	switch {
	case strings.HasSuffix(w, "ies") && len(w) > 4:
		w = w[:len(w)-3] + "y"
	case strings.HasSuffix(w, "ied") && len(w) > 4:
		w = w[:len(w)-3] + "y"
	case strings.HasSuffix(w, "ing") && len(w) > 5:
		w = w[:len(w)-3]
		if len(w) >= 3 && w[len(w)-1] == w[len(w)-2] {
			w = w[:len(w)-1]
		}
	case strings.HasSuffix(w, "ed") && len(w) > 4:
		w = w[:len(w)-2]
		if len(w) >= 3 && w[len(w)-1] == w[len(w)-2] {
			w = w[:len(w)-1]
		}
	case strings.HasSuffix(w, "es") && len(w) > 4:
		w = w[:len(w)-2]
	case strings.HasSuffix(w, "s") && len(w) > 3 && !strings.HasSuffix(w, "ss"):
		w = w[:len(w)-1]
	}
	// Normalize trailing silent 'e' on longer stems so "believe"/"believing" and "realize"/"realized" align.
	if len(w) >= 5 && strings.HasSuffix(w, "e") {
		w = w[:len(w)-1]
	}
	return w
}

func extractNormalizedTokens(s string) []string {
	var tokens []string
	var cur strings.Builder
	for _, r := range strings.ToLower(s) {
		if unicode.IsLetter(r) || unicode.IsDigit(r) {
			cur.WriteRune(r)
		} else if cur.Len() > 0 {
			tokens = append(tokens, cur.String())
			cur.Reset()
		}
	}
	if cur.Len() > 0 {
		tokens = append(tokens, cur.String())
	}
	return tokens
}

func cueMatchesPhrase(cueText, phrase string) bool {
	phraseTokens := extractNormalizedTokens(phrase)
	if len(phraseTokens) == 0 {
		return false
	}
	cueTokens := extractNormalizedTokens(cueText)
	if len(cueTokens) == 0 {
		return false
	}

	cueExact := make(map[string]bool, len(cueTokens))
	cueStems := make(map[string]bool, len(cueTokens))
	for _, tok := range cueTokens {
		cueExact[tok] = true
		cueStems[stemWordform(tok)] = true
	}

	for _, pt := range phraseTokens {
		if !cueExact[pt] && !cueStems[stemWordform(pt)] {
			return false
		}
	}
	return true
}

func cueMatchesQuote(cueText, quote string) bool {
	qNorm := strings.ToLower(strings.TrimSpace(lessonMultiSpaceRegex.ReplaceAllString(quote, " ")))
	if qNorm == "" {
		return false
	}
	cNorm := strings.ToLower(strings.TrimSpace(lessonMultiSpaceRegex.ReplaceAllString(cueText, " ")))
	if strings.Contains(cNorm, qNorm) || (len(cNorm) >= 8 && strings.Contains(qNorm, cNorm)) {
		return true
	}

	qTokens := extractNormalizedTokens(qNorm)
	cTokens := extractNormalizedTokens(cNorm)
	if len(qTokens) == 0 || len(cTokens) == 0 {
		return false
	}

	cStems := make(map[string]bool, len(cTokens))
	for _, tok := range cTokens {
		cStems[tok] = true
		cStems[stemWordform(tok)] = true
	}

	matched := 0
	for _, qt := range qTokens {
		if cStems[qt] || cStems[stemWordform(qt)] {
			matched++
		}
	}
	if len(qTokens) == 1 {
		return matched == 1
	}
	return matched >= 2 && float64(matched)/float64(len(qTokens)) >= 0.6
}

func timestampInCueRange(ts float64, cue indexedSubtitleCue, toleranceSec float64) bool {
	return ts >= cue.Start-toleranceSec && ts <= cue.End+toleranceSec
}

func parseTimestampSeconds(text string) (float64, bool) {
	m := cueTimestampRegex.FindStringSubmatch(text)
	if len(m) != 3 {
		return 0, false
	}
	var mins, secs int
	if _, err := fmt.Sscanf(m[1], "%d", &mins); err != nil {
		return 0, false
	}
	if _, err := fmt.Sscanf(m[2], "%d", &secs); err != nil || secs >= 60 {
		return 0, false
	}
	return float64(mins*60 + secs), true
}

func findCueForVocab(item dto.LessonVocabularyItem, cues []indexedSubtitleCue) (indexedSubtitleCue, bool) {
	if len(cues) == 0 {
		return indexedSubtitleCue{}, false
	}
	// Pass 1: near claimed timestamp AND matching word/context
	for _, cue := range cues {
		if timestampInCueRange(item.TimestampSec, cue, 5.0) &&
			(cueMatchesPhrase(cue.Text, item.Word) || cueMatchesQuote(cue.Text, item.Context)) {
			return cue, true
		}
	}
	// Pass 2: anywhere in transcript matching both word and context
	for _, cue := range cues {
		if cueMatchesPhrase(cue.Text, item.Word) && cueMatchesQuote(cue.Text, item.Context) {
			return cue, true
		}
	}
	// Pass 3: anywhere in transcript matching target word (with wordforms)
	for _, cue := range cues {
		if cueMatchesPhrase(cue.Text, item.Word) {
			return cue, true
		}
	}
	return indexedSubtitleCue{}, false
}

func findCueForQuote(quote string, cues []indexedSubtitleCue) (indexedSubtitleCue, bool) {
	for _, cue := range cues {
		if cueMatchesQuote(cue.Text, quote) {
			return cue, true
		}
	}
	return indexedSubtitleCue{}, false
}

// GroundLessonPlan verifies every scene-level claim, quote, and timestamp against the
// provided subtitles (with wordform matching), drops fabricated quotes/timestamps, labels
// synthetic teaching examples separately, and reports incomplete sections before publishing.
func GroundLessonPlan(plan *dto.LessonPlan, subtitles []dto.SubtitleCueDTO, providerUsed string) *dto.LessonPlan {
	if plan == nil {
		return nil
	}
	cues := buildIndexedCues(subtitles)
	groundedCount := 0
	droppedUnverified := 0

	// 1. Ground vocabulary items
	verifiedVocab := make([]dto.LessonVocabularyItem, 0, len(plan.Vocabulary))
	seenWords := make(map[string]bool, len(plan.Vocabulary))
	for _, item := range plan.Vocabulary {
		wordKey := strings.ToLower(strings.TrimSpace(item.Word))
		if wordKey == "" || seenWords[wordKey] {
			continue
		}
		cue, ok := findCueForVocab(item, cues)
		if !ok {
			droppedUnverified++
			continue
		}
		seenWords[wordKey] = true
		item.TimestampSec = cue.Start
		item.Context = cue.Text
		item.SourceType = dto.LessonSourceTranscriptQuote
		item.CueRef = cueToRef(cue)
		verifiedVocab = append(verifiedVocab, item)
		groundedCount++
	}
	plan.Vocabulary = verifiedVocab

	// 2. Ground grammar points (distinguish transcript quotes vs synthetic teaching examples)
	verifiedGrammar := make([]dto.LessonGrammarPoint, 0, len(plan.GrammarFocus))
	for _, gf := range plan.GrammarFocus {
		if cue, ok := findCueForQuote(gf.ExampleFromVideo, cues); ok {
			gf.ExampleFromVideo = cue.Text
			gf.SourceType = dto.LessonSourceTranscriptQuote
			gf.CueRef = cueToRef(cue)
			verifiedGrammar = append(verifiedGrammar, gf)
			groundedCount++
			continue
		}
		if providerUsed == "ai" &&
			strings.TrimSpace(gf.Pattern) != "" &&
			strings.TrimSpace(gf.ExerciseGapFill) != "" &&
			strings.TrimSpace(gf.ExerciseAnswer) != "" {
			gf.SourceType = dto.LessonSourceTeachingExample
			gf.CueRef = nil
			verifiedGrammar = append(verifiedGrammar, gf)
			continue
		}
		droppedUnverified++
	}
	plan.GrammarFocus = verifiedGrammar

	// 3. Ground comprehension questions
	verifiedQuestions := make([]dto.LessonQuestion, 0, len(plan.ComprehensionQuestions))
	for _, q := range plan.ComprehensionQuestions {
		if len(q.Options) == 0 || strings.TrimSpace(q.Question) == "" {
			droppedUnverified++
			continue
		}
		if q.CorrectIndex < 0 || q.CorrectIndex >= len(q.Options) {
			q.CorrectIndex = 0
		}

		// Already has a cue_ref from the algorithmic generator: verify index & text.
		if q.CueRef != nil {
			matched := false
			for _, cue := range cues {
				if cue.Index == q.CueRef.CueIndex && cueMatchesQuote(cue.Text, q.CueRef.Quote) {
					q.CueRef = cueToRef(cue)
					q.SourceType = dto.LessonSourceTranscriptQuote
					matched = true
					break
				}
			}
			if matched {
				verifiedQuestions = append(verifiedQuestions, q)
				groundedCount++
				continue
			}
		}

		combinedText := q.Question + " " + q.Explanation
		tsSec, hasTS := parseTimestampSeconds(combinedText)
		snippets := quotedSnippetRegex.FindAllStringSubmatch(q.Question, -1)

		var matchedCue indexedSubtitleCue
		foundCue := false
		if hasTS {
			for _, cue := range cues {
				if math.Abs(cue.Start-tsSec) <= 5.0 || timestampInCueRange(tsSec, cue, 5.0) {
					if len(snippets) == 0 {
						matchedCue = cue
						foundCue = true
						break
					}
					for _, sn := range snippets {
						if cueMatchesQuote(cue.Text, sn[1]) || cueMatchesPhrase(cue.Text, sn[1]) {
							matchedCue = cue
							foundCue = true
							break
						}
					}
					if foundCue {
						break
					}
				}
			}
			if !foundCue {
				// Claimed a specific timestamp not supported by the transcript -> drop fabricated question.
				droppedUnverified++
				continue
			}
		} else if len(snippets) > 0 {
			for _, sn := range snippets {
				if cue, ok := findCueForQuote(sn[1], cues); ok {
					matchedCue = cue
					foundCue = true
					break
				}
			}
		}

		if foundCue {
			q.CueRef = cueToRef(matchedCue)
			q.SourceType = dto.LessonSourceTranscriptQuote
			verifiedQuestions = append(verifiedQuestions, q)
			groundedCount++
			continue
		}

		// General comprehension question from AI without fabricated timestamp: verify token overlap with transcript.
		if providerUsed == "ai" && len(cues) > 0 {
			qTokens := extractNormalizedTokens(q.Question + " " + strings.Join(q.Options, " "))
			bestOverlap := 0
			var bestCue indexedSubtitleCue
			for _, cue := range cues {
				overlap := 0
				for _, qt := range qTokens {
					if len(qt) >= 4 && !lessonStopWords[qt] && cueMatchesPhrase(cue.Text, qt) {
						overlap++
					}
				}
				if overlap > bestOverlap {
					bestOverlap = overlap
					bestCue = cue
				}
			}
			if bestOverlap >= 2 {
				q.CueRef = cueToRef(bestCue)
				q.SourceType = dto.LessonSourceTranscriptQuote
				verifiedQuestions = append(verifiedQuestions, q)
				groundedCount++
				continue
			}
			q.CueRef = nil
			q.SourceType = dto.LessonSourceTeachingExample
			verifiedQuestions = append(verifiedQuestions, q)
			continue
		}

		droppedUnverified++
	}
	plan.ComprehensionQuestions = verifiedQuestions

	// 4. Draft completeness status
	incomplete := make([]string, 0, 3)
	if len(plan.Vocabulary) == 0 {
		incomplete = append(incomplete, "vocabulary")
	}
	if len(plan.ComprehensionQuestions) == 0 {
		incomplete = append(incomplete, "comprehension_questions")
	}
	if len(plan.GrammarFocus) == 0 {
		incomplete = append(incomplete, "grammar_focus")
	}

	isPartial := len(incomplete) > 0
	suggestedAction := ""
	if len(cues) == 0 {
		suggestedAction = "No usable subtitles were found in this fragment. Load subtitles or select a video segment with dialogue before publishing."
	} else if isPartial {
		suggestedAction = "This fragment does not contain enough varied dialogue for all lesson sections. Select a longer fragment or complete the missing sections manually before publishing."
	}

	plan.DraftStatus = &dto.LessonDraftStatus{
		IsPartial:          isPartial,
		IncompleteSections: incomplete,
		SuggestedAction:    suggestedAction,
		GroundedQuoteCount: groundedCount,
		DroppedUnverified:  droppedUnverified,
		ProviderUsed:       providerUsed,
	}

	return plan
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

func cleanLetterWord(raw string) string {
	trimmed := strings.Trim(raw, ",.?!\"'`:;()[]{}-—…«»¡¿")
	lower := strings.ToLower(trimmed)
	if lower == "" {
		return ""
	}
	for _, r := range lower {
		if !unicode.IsLetter(r) {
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

	if isASCIIAlpha(word) {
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
		}
	}

	if utf8.RuneCountInString(word) >= 9 {
		cefr = "B2"
	}
	return fmt.Sprintf("Content vocabulary ('%s') used in the dialogue: \"%s\"", word, truncateSentence(cueText, 80)), cefr
}

func truncateSentence(s string, maxLen int) string {
	s = strings.TrimSpace(s)
	runes := []rune(s)
	if len(runes) <= maxLen {
		return s
	}
	return strings.TrimSpace(string(runes[:maxLen-3])) + "..."
}

func extractLessonVocabulary(subtitles []dto.SubtitleCueDTO, level string) []dto.LessonVocabularyItem {
	sampled := sampleIndexedSubtitlesEvenly(subtitles, 100)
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
			w := cleanLetterWord(rawTok)
			if w == "" || seenWords[w] {
				continue
			}
			if entry, ok := curatedLessonLexicon[w]; ok {
				seenWords[w] = true
				vocabList = append(vocabList, dto.LessonVocabularyItem{
					Word:         w,
					Definition:   entry.Definition,
					Context:      cue.Text,
					TimestampSec: cue.Start,
					CEFR:         entry.CEFR,
					SourceType:   dto.LessonSourceTranscriptQuote,
					CueRef:       cueToRef(cue),
				})
				if len(vocabList) >= 6 {
					return vocabList
				}
			}
		}
	}

	// Pass 2: Pick substantive content words (len >= 6 runes, not proper nouns, not stopwords)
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
			w := cleanLetterWord(rawTok)
			if utf8.RuneCountInString(w) < 6 || lessonStopWords[w] || seenWords[w] {
				continue
			}
			seenWords[w] = true
			def, cefr := buildDescriptiveDefinition(w, cue.Text, level)
			vocabList = append(vocabList, dto.LessonVocabularyItem{
				Word:         w,
				Definition:   def,
				Context:      cue.Text,
				TimestampSec: cue.Start,
				CEFR:         cefr,
				SourceType:   dto.LessonSourceTranscriptQuote,
				CueRef:       cueToRef(cue),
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
	sampled := sampleIndexedSubtitlesEvenly(subtitles, 120)

	for _, spec := range lessonGrammarSpecs {
		for _, cue := range sampled {
			sentence := cue.Text
			if utf8.RuneCountInString(sentence) < 18 {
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
						SourceType:       dto.LessonSourceTranscriptQuote,
						CueRef:           cueToRef(cue),
					},
				}
			}
		}
	}

	// Fallback if no regex pattern matched: build an authentic gap-fill from a real subtitle sentence.
	for _, cue := range sampled {
		sentence := cue.Text
		words := strings.Fields(sentence)
		if len(words) >= 6 {
			targetIdx := len(words) / 2
			answer := strings.Trim(words[targetIdx], ",.?!\"';:")
			if utf8.RuneCountInString(answer) >= 3 {
				wordsCopy := make([]string, len(words))
				copy(wordsCopy, words)
				wordsCopy[targetIdx] = "___"
				return []dto.LessonGrammarPoint{
					{
						Pattern:          "Sentence Structure & Contextual Collocation",
						Rule:             "Pay attention to how verbs, modifiers, and complements combine naturally in spoken dialogue.",
						ExampleFromVideo: sentence,
						ExerciseGapFill:  strings.Join(wordsCopy, " "),
						ExerciseAnswer:   answer,
						SourceType:       dto.LessonSourceTranscriptQuote,
						CueRef:           cueToRef(cue),
					},
				}
			}
		}
	}

	// Never fabricate a fake video quote when subtitles lack a usable sentence.
	return []dto.LessonGrammarPoint{}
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

func buildComprehensionQuestions(subtitles []dto.SubtitleCueDTO, vocab []dto.LessonVocabularyItem) []dto.LessonQuestion {
	sampled := sampleIndexedSubtitlesEvenly(subtitles, 30)
	// Keep only cues with enough substance (>= 3 words) to form real comprehension questions.
	substantive := make([]indexedSubtitleCue, 0, len(sampled))
	for _, cue := range sampled {
		if len(strings.Fields(cue.Text)) >= 3 {
			substantive = append(substantive, cue)
		}
	}
	if len(substantive) == 0 {
		return []dto.LessonQuestion{}
	}

	questions := make([]dto.LessonQuestion, 0, 3)
	usedCueIdx := make(map[int]bool, 3)

	// Question 1: Grounded in a verified vocabulary item and its cue
	if len(vocab) > 0 && vocab[0].Context != "" && vocab[0].CueRef != nil {
		v := vocab[0]
		ts := formatCueTimestamp(v.TimestampSec)
		usedCueIdx[v.CueRef.CueIndex] = true
		questions = append(questions, dto.LessonQuestion{
			Question: fmt.Sprintf("At %s, the dialogue states: \"%s\" — how is the word \"%s\" used here?", ts, truncateSentence(v.Context, 95), v.Word),
			Type:     "multiple-choice",
			Options: []string{
				v.Definition,
				"A technical instruction unrelated to the speakers' situation",
				"A formal apology for arriving late to a business meeting",
				"A weather forecast warning about an upcoming storm",
			},
			CorrectIndex: 0,
			Explanation:  fmt.Sprintf("In this scene (%s), \"%s\" means: %s", ts, v.Word, v.Definition),
			SourceType:   dto.LessonSourceTranscriptQuote,
			CueRef:       v.CueRef,
		})
	}

	// Question 2: True/False grounded in a distinct middle cue
	midCue := substantive[len(substantive)/2]
	if !usedCueIdx[midCue.Index] || len(questions) == 0 {
		usedCueIdx[midCue.Index] = true
		midTs := formatCueTimestamp(midCue.Start)
		questions = append(questions, dto.LessonQuestion{
			Question:     fmt.Sprintf("True or False: At %s in the video, the speaker says \"%s\"", midTs, truncateSentence(midCue.Text, 100)),
			Type:         "true-false",
			Options:      []string{"True", "False"},
			CorrectIndex: 0,
			Explanation:  fmt.Sprintf("This exact line appears in the transcript at %s.", midTs),
			SourceType:   dto.LessonSourceTranscriptQuote,
			CueRef:       cueToRef(midCue),
		})
	}

	// Question 3: Multiple-choice grounded in a distinct final cue
	lastCue := substantive[len(substantive)-1]
	if !usedCueIdx[lastCue.Index] {
		usedCueIdx[lastCue.Index] = true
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
			SourceType:   dto.LessonSourceTranscriptQuote,
			CueRef:       cueToRef(lastCue),
		})
	}

	return questions
}

func (s *AIService) generateAlgorithmicLessonPlan(req dto.GenerateLessonRequest) *dto.LessonPlan {
	level := strings.TrimSpace(req.TargetLevel)
	if level == "" {
		level = "B1"
	}
	title := SanitizeLessonTitle(req.Title)

	vocabList := extractLessonVocabulary(req.Subtitles, level)
	grammarFocus := extractLessonGrammarFocus(req.Subtitles)
	questions := buildComprehensionQuestions(req.Subtitles, vocabList)

	vocabWordsPreview := make([]string, 0, 3)
	for i := 0; i < len(vocabList) && i < 3; i++ {
		vocabWordsPreview = append(vocabWordsPreview, vocabList[i].Word)
	}
	vocabSummary := strings.Join(vocabWordsPreview, ", ")

	summary := fmt.Sprintf("CEFR %s draft based on \"%s\".", level, title)
	if vocabSummary != "" {
		summary = fmt.Sprintf("CEFR %s lesson based on \"%s\", focusing on contextual vocabulary (%s), grammar in authentic dialogue, and listening comprehension.", level, title, vocabSummary)
	}

	speakingPrompts := make([]string, 0, 3)
	sampled := sampleIndexedSubtitlesEvenly(req.Subtitles, 5)
	if len(sampled) > 0 {
		speakingPrompts = append(speakingPrompts,
			fmt.Sprintf("Consider the line \"%s\" from \"%s\". Do you agree with the speaker's point of view? Why or why not?", truncateSentence(sampled[0].Text, 85), title),
		)
	}
	if vocabSummary != "" {
		speakingPrompts = append(speakingPrompts,
			fmt.Sprintf("Use at least two target words (%s) to describe a real situation or conversation from your own life.", vocabSummary),
		)
	}
	speakingPrompts = append(speakingPrompts,
		"Which moment or statement in this video stood out to you the most, and how would you react in that situation?",
	)

	homework := fmt.Sprintf("Write a 4-5 sentence reflection or record a 60-second voice note about \"%s\".", title)
	if vocabSummary != "" {
		homework = fmt.Sprintf("Write a 4-5 sentence reflection or record a 60-second voice note about \"%s\" using target vocabulary (%s).", title, vocabSummary)
	}

	plan := &dto.LessonPlan{
		Title:                  title,
		Level:                  level,
		EstimatedTimeMin:       45,
		Summary:                summary,
		Vocabulary:             vocabList,
		ComprehensionQuestions: questions,
		GrammarFocus:           grammarFocus,
		SpeakingPrompts:        speakingPrompts,
		HomeworkIdea:           homework,
	}

	return GroundLessonPlan(plan, req.Subtitles, "transcript_fallback")
}

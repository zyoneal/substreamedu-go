package service

import (
	"fmt"
	"regexp"
	"strings"
	"unicode"
	"unicode/utf8"

	"github.com/substreamedu/substreamedu-dictionary-service/internal/dto"
)

var (
	lessonSoundCaption    = regexp.MustCompile(`(?i)^(?:(?:background |upbeat |soft |instrumental )?music(?: throughout| playing| continues)?|beeping|tone|applause|laughter|silence)[.!]?$`)
	lessonSingleQuote     = regexp.MustCompile(`(?:^|[[:space:]:,(])'((?:[^']|'[[:alpha:]])+)'(?:$|[[:space:].,;:!?)])`)
	lessonFileExtRegex    = regexp.MustCompile(`(?i)\.(srt|vtt|mp4|mkv|avi|mov|wmv|flv|webm|sub|ass)$`)
	lessonReleaseTagRegex = regexp.MustCompile(`(?i)\b(1080p|720p|2160p|480p|4k|bluray|brrip|webrip|web-dl|hdrip|dvdrip|x264|x265|h264|h265|hevc|aac|ac3|dts|proper|repack|yify|yts|rarbg)\b.*$`)
	lessonMultiSpaceRegex = regexp.MustCompile(`\s+`)
	cueTimestampRegex     = regexp.MustCompile(`\b(\d{1,2}):(\d{2})\b`)
	quotedSnippetRegex    = regexp.MustCompile(`"[^"]+"|“[^”]+”|«[^»]+»|‘(?:[^’]|’[[:alpha:]])+’`)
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
		if txt == "" || lessonSoundCaption.MatchString(txt) {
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

// The same white space as \s in JavaScript, with the no-break spaces of pasted pages.
var lessonLineEnd = regexp.MustCompile(`([.!?])[\s\v\p{Z}\x{FEFF}]+`)

// textLines splits a plain text the way the lesson editor does (reviewLines),
// so a quote taken here is found again when the teacher checks a question.
// Only the beginning of a long text is used: whole lines, up to 5000 characters.
func textLines(text string) []dto.SubtitleCueDTO {
	lines := []string{}
	for _, line := range strings.Split(lessonLineEnd.ReplaceAllString(text, "$1\n"), "\n") {
		if line = strings.TrimSpace(line); line != "" {
			lines = append(lines, line)
		}
	}
	size, left := (len(lines)+89)/90, 5000
	var cues []dto.SubtitleCueDTO
	for i := 0; i < len(lines); i += size {
		line := []rune(strings.Join(lines[i:min(i+size, len(lines))], " "))
		if len(line) > left {
			// A paragraph without full stops can hold the whole text: keep its beginning.
			if left >= 500 {
				cues = append(cues, dto.SubtitleCueDTO{Text: strings.TrimSpace(string(line[:left]))})
			}
			break
		}
		cues = append(cues, dto.SubtitleCueDTO{Text: string(line)})
		left -= len(line)
	}
	return cues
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
	words, target := extractNormalizedTokens(cueText), extractNormalizedTokens(phrase)
	if len(target) == 0 || len(target) > len(words) {
		return false
	}
	for start := 0; start <= len(words)-len(target); start++ {
		match := true
		for i, token := range target {
			word := words[start+i]
			if word != token && stemWordform(word) != stemWordform(token) {
				match = false
				break
			}
		}
		if match {
			return true
		}
	}
	return false
}

func cueMatchesQuote(cueText, quote string) bool {
	text := strings.Join(extractNormalizedTokens(cueText), " ")
	fragment := strings.Join(extractNormalizedTokens(quote), " ")
	return fragment != "" && strings.Contains(" "+text+" ", " "+fragment+" ")
}

// A timestamp alone cannot substantiate a claim. Ignore distractors when
// checking that the question or its answer refers to the selected cue.
func questionMatchesCue(cue string, q dto.LessonQuestion, snippets []string) bool {
	for _, snippet := range snippets {
		if !cueMatchesQuote(cue, snippet) {
			return false
		}
	}
	answer := q.Options[q.CorrectIndex]
	// With an explicit quote, require the answer itself, not just a shared noun.
	if len(snippets) > 0 {
		return cueMatchesQuote(cue, answer)
	}
	supported := cueMatchesPhrase(cue, answer)
	for _, word := range extractNormalizedTokens(answer) {
		if len(word) >= 4 && !lessonStopWords[word] && cueMatchesPhrase(cue, word) {
			supported = true
		}
	}
	if !supported {
		return false
	}
	seen := make(map[string]bool)
	for _, token := range extractNormalizedTokens(q.Question + " " + q.Options[q.CorrectIndex]) {
		if len(token) >= 4 && !lessonStopWords[token] && cueMatchesPhrase(cue, token) {
			seen[stemWordform(token)] = true
		}
	}
	return len(seen) >= 2
}

// A general lead-in can share a noun with the answer. Prefer the line
// containing the actual detail, preserving the earliest timestamp on ties.
func lessonEvidenceScore(text string, q dto.LessonQuestion, quotes [][]string) int {
	for _, quote := range quotes {
		if !cueMatchesQuote(text, quote[1]) {
			return -1
		}
	}
	answer := q.Options[q.CorrectIndex]
	if cueMatchesQuote(text, answer) {
		return 1000
	}
	words := map[string]bool{}
	for _, token := range extractNormalizedTokens(text) {
		words[stemWordform(token)] = true
	}
	score := 0
	for _, token := range extractNormalizedTokens(answer) {
		if !lessonStopWords[token] && words[stemWordform(token)] {
			score++
		}
	}
	return score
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
			cueMatchesPhrase(cue.Text, item.Word) {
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
		if strings.TrimSpace(item.Definition) == "" || strings.EqualFold(item.Definition, wordKey) {
			entry, ok := curatedLessonLexicon[wordKey]
			if !ok {
				droppedUnverified++
				continue
			}
			item.Definition = entry.Definition
			item.CEFR = entry.CEFR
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
		if gf.ExerciseGapFill == "" && gf.ExerciseAnswer == "" && gf.ExampleFromVideo != "" {
			if replacements := extractLessonGrammarFocus([]dto.SubtitleCueDTO{{Text: gf.ExampleFromVideo}}); len(replacements) > 0 {
				gf = replacements[0]
			}
		}
		restored := strings.Replace(gf.ExerciseGapFill, "___", strings.TrimSpace(gf.ExerciseAnswer), 1)
		synthetic := strings.TrimSpace(gf.ExampleFromVideo) == "" && providerUsed == "ai"
		if synthetic {
			gf.ExampleFromVideo = restored
		}
		if strings.TrimSpace(gf.Pattern) == "" || strings.TrimSpace(gf.Rule) == "" || strings.Count(gf.ExerciseGapFill, "___") != 1 || strings.TrimSpace(gf.ExerciseAnswer) == "" ||
			!strings.EqualFold(strings.Join(strings.Fields(restored), " "), strings.Join(strings.Fields(gf.ExampleFromVideo), " ")) {
			droppedUnverified++
			continue
		}
		if cue, ok := findCueForQuote(gf.ExampleFromVideo, cues); ok && !synthetic {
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
	seenQuestions := map[string]bool{}
	for _, q := range plan.ComprehensionQuestions {
		key := strings.ToLower(strings.Join(strings.Fields(q.Question), " "))
		distinct := map[string]bool{}
		for _, option := range q.Options {
			normalized := strings.ToLower(strings.Join(strings.Fields(option), " "))
			if normalized != "" {
				distinct[normalized] = true
			}
		}
		if len(q.Options) < 2 || len(distinct) != len(q.Options) || key == "" || seenQuestions[key] {
			droppedUnverified++
			continue
		}
		if q.CorrectIndex < 0 || q.CorrectIndex >= len(q.Options) || (providerUsed == "ai" && invalidReasonChoices(q)) {
			droppedUnverified++
			continue
		}

		// Only the deterministic generator supplies trusted cue references.
		if q.CueRef != nil && providerUsed != "ai" {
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
				seenQuestions[key] = true
				verifiedQuestions = append(verifiedQuestions, q)
				groundedCount++
				continue
			}
		}

		combinedText := q.Question + " " + q.Explanation + " " + q.Options[q.CorrectIndex]
		tsSec, hasTS := parseTimestampSeconds(combinedText)
		snippets := quotedSnippetRegex.FindAllString(combinedText, -1)

		quotes := lessonSingleQuote.FindAllStringSubmatch(combinedText, -1)
		best, score := -1, -1
		for i, cue := range cues {
			if hasTS && cue.End > 0 && !timestampInCueRange(tsSec, cue, 5.0) {
				continue
			}
			if !questionMatchesCue(cue.Text, q, snippets) || (providerUsed == "ai" && !supportsGeneratedReason(q, cue.Text)) {
				continue
			}
			if rank := lessonEvidenceScore(cue.Text, q, quotes); rank > score {
				best, score = i, rank
			}
		}
		if best >= 0 {
			q.CueRef = cueToRef(cues[best])
			q.SourceType = dto.LessonSourceTranscriptQuote
			seenQuestions[key] = true
			verifiedQuestions = append(verifiedQuestions, q)
			groundedCount++
			continue
		}
		droppedUnverified++
	}
	plan.ComprehensionQuestions = verifiedQuestions

	setLessonStatus(plan, len(cues), providerUsed, groundedCount, droppedUnverified)
	return plan
}

func setLessonStatus(plan *dto.LessonPlan, cueCount int, providerUsed string, groundedCount, droppedUnverified int) {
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
	if cueCount == 0 {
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

}

type curatedLexeme struct {
	Definition string
	CEFR       string
}

var curatedLessonLexicon = map[string]curatedLexeme{
	"simmer":         {"To cook in liquid that is just below boiling.", "B1"},
	"espresso":       {"A small, strong coffee made by forcing hot water through ground coffee.", "A2"},
	"consistency":    {"The habit of doing something regularly in the same way.", "B2"},
	"resilience":     {"The ability to recover after difficulty or damage.", "B2"},
	"overnight":      {"During or for the whole night.", "B1"},
	"sunrise":        {"The time when the sun first appears in the morning.", "A2"},
	"uncluttered":    {"Simple and easy to see because there are few unnecessary details.", "B2"},
	"simplify":       {"To make something easier to understand or use.", "B1"},
	"документація":   {"A set of documents explaining how something works.", "B2"},
	"documentación":  {"A collection of documents about a subject.", "B1"},
	"проект":         {"A planned piece of work with a specific goal.", "B1"},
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

func extractLessonVocabulary(subtitles []dto.SubtitleCueDTO) []dto.LessonVocabularyItem {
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

	return vocabList
}

type grammarDetectorSpec struct {
	Pattern string
	Rule    string
	Regex   *regexp.Regexp
}

var lessonGrammarSpecs = []grammarDetectorSpec{
	{Pattern: "Time expressions with before", Rule: "Use before + a noun to place an event earlier in time.", Regex: regexp.MustCompile(`(?i)\bbefore (?:sunrise|sunset|noon|midnight|breakfast|lunch|dinner|the [a-z]+)\b`)},
	{Pattern: "Linking verbs", Rule: "Use feel + an adjective to describe the impression something gives.", Regex: regexp.MustCompile(`(?i)\bfeels? [a-z]+ed\b`)},
	{Pattern: "Start + -ing", Rule: "Use start followed by an -ing form to describe when an activity begins.", Regex: regexp.MustCompile(`(?i)\bstarts? [a-z]+ing\b`)},
	{Pattern: "Present perfect", Rule: "Use has or have with a past participle for a past action with a result now.", Regex: regexp.MustCompile(`(?i)\b(?:has|have) (?:taken|made|seen|gone|done|found|written)\b`)},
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
		Regex:   regexp.MustCompile(`(?i)\b((?:need|needs|needed|want|wanted|going|used|supposed|expected|able)\s+to\s+[a-z]{2,})\b`),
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

var lessonWordPattern = regexp.MustCompile(`[\p{L}]+`)

// During an outage, test listening recall with actual words from this clip.
func buildComprehensionQuestions(subtitles []dto.SubtitleCueDTO) []dto.LessonQuestion {
	cues := sampleIndexedSubtitlesEvenly(subtitles, 30)
	questions := make([]dto.LessonQuestion, 0, 3)
	var words []string
	seen := map[string]bool{}
	for _, cue := range cues {
		for _, raw := range strings.Fields(cue.Text) {
			w := cleanLetterWord(raw)
			if utf8.RuneCountInString(w) < 4 || lessonStopWords[w] || seen[w] {
				continue
			}
			seen[w] = true
			words = append(words, strings.Trim(raw, ",.?!\"();:"))
		}
	}
	if len(words) < 2 {
		return questions
	}
	used := map[string]bool{}
	for _, cue := range cues {
		if len(strings.Fields(cue.Text)) < 4 || len(cue.Text) > 280 {
			continue
		}
		for _, location := range lessonWordPattern.FindAllStringIndex(cue.Text, -1) {
			word := cue.Text[location[0]:location[1]]
			normalized := strings.ToLower(word)
			if used[normalized] || !seen[normalized] || strings.Count(strings.ToLower(cue.Text), normalized) > 1 {
				continue
			}
			options := []string{word}
			for _, other := range words {
				if other != word && !cueMatchesPhrase(cue.Text, other) {
					options = append(options, other)
				}
				if len(options) == 4 {
					break
				}
			}
			if len(options) == 1 {
				for _, other := range words {
					if !strings.EqualFold(other, word) {
						options = append(options, other)
						break
					}
				}
			}
			key := (cue.Index + len([]rune(word)) + len(questions)) % len(options)
			options[key], options[0] = options[0], options[key]
			gap := cue.Text[:location[0]] + "___" + cue.Text[location[1]:]
			questions = append(questions, dto.LessonQuestion{
				Question: fmt.Sprintf("Listen at %s. Which word completes this line? %s", formatCueTimestamp(cue.Start), gap),
				Type:     "multiple-choice", Options: options, CorrectIndex: key, Explanation: cue.Text,
				SourceType: dto.LessonSourceTranscriptQuote, CueRef: cueToRef(cue),
			})
			used[normalized] = true
			break
		}
		if len(questions) == 3 {
			break
		}
	}
	return questions
}

func (s *AIService) generateAlgorithmicLessonPlan(req dto.GenerateLessonRequest) *dto.LessonPlan {
	level := strings.TrimSpace(req.TargetLevel)
	if level == "" {
		level = "B1"
	}
	title := SanitizeLessonTitle(req.Title)

	vocabList := extractLessonVocabulary(req.Subtitles)
	grammarFocus := extractLessonGrammarFocus(req.Subtitles)
	questions := buildComprehensionQuestions(req.Subtitles)

	vocabWordsPreview := make([]string, 0, 3)
	for i := 0; i < len(vocabList) && i < 3; i++ {
		vocabWordsPreview = append(vocabWordsPreview, vocabList[i].Word)
	}
	vocabSummary := strings.Join(vocabWordsPreview, ", ")

	summary := "Listen to the excerpt, then retell it in your own words."
	speakingPrompts := []string{}
	homework := ""
	if len(req.Subtitles) > 0 {
		speakingPrompts = append(speakingPrompts, "What happened in the clip? Retell it in two sentences and quote one line as evidence.")
		homework = "Record a short retelling. Replay the clip and correct one detail in your recording."
	}
	if vocabSummary != "" {
		speakingPrompts = append(speakingPrompts, fmt.Sprintf("Choose one expression (%s). Use it in a new conversation with a partner.", vocabSummary))
	}

	plan := &dto.LessonPlan{
		Title:                  title,
		Level:                  level,
		EstimatedTimeMin:       3 + 2*len(questions) + len(vocabList) + 3*len(grammarFocus),
		Summary:                summary,
		Vocabulary:             vocabList,
		ComprehensionQuestions: questions,
		GrammarFocus:           grammarFocus,
		SpeakingPrompts:        speakingPrompts,
		HomeworkIdea:           homework,
	}

	return GroundLessonPlan(plan, req.Subtitles, "transcript_fallback")
}

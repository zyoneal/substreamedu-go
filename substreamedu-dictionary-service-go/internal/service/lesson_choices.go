package service

import (
	"hash/crc32"
	"strings"
	"unicode"
	"unicode/utf8"

	"github.com/substreamedu/substreamedu-dictionary-service/internal/dto"
)

// A provider supplies the answer itself. Derive the key after placing it
// among the alternatives so a mistaken numeric index cannot change the answer.
func assembleChoices(q *dto.LessonQuestion, answer string, alternatives []string, slot int) bool {
	q.CorrectIndex = -1
	if len(alternatives) != 2 || len(q.Options) > 0 || strings.TrimSpace(q.Explanation) == "" {
		return false
	}
	options := []string{strings.TrimSpace(answer), strings.TrimSpace(alternatives[0]), strings.TrimSpace(alternatives[1])}
	seen := map[string]bool{}
	for _, opt := range options {
		key := questionKey(opt)
		if key == "" || seen[key] || len(strings.Fields(opt)) > 8 || len([]rune(opt)) > 180 {
			return false
		}
		if words := strings.Fields(key); len(words) > 1 {
			switch words[len(words)-1] {
			case "and", "or", "but", "because", "whether":
				return false
			}
		}
		seen[key] = true
	}
	q.Type = "multiple-choice"
	q.Options = options
	q.CorrectIndex = slot % len(options)
	options[0], options[q.CorrectIndex] = options[q.CorrectIndex], options[0]
	return true
}

func firstChoiceSlot(questions []dto.LessonQuestion) int {
	if len(questions) == 0 {
		return 0
	}
	return int(crc32.ChecksumIEEE([]byte(questions[0].Question)) % 3)
}

// Fill an omitted reference only when a single subtitle supports the span.
func uniqueAnswerLine(cues []dto.SubtitleCueDTO, answer string) int {
	line := 0
	for i, c := range cues {
		if cueMatchesQuote(c.Text, answer) {
			if line != 0 {
				return 0
			}
			line = i + 1
		}
	}
	return line
}

func standaloneChoice(cues []dto.SubtitleCueDTO, i int) bool {
	if i < 0 || i >= len(cues) || lessonSoundCaption.MatchString(strings.TrimSpace(cues[i].Text)) {
		return false
	}
	if i > 0 && continuesPractice(cues[i-1], cues[i]) {
		return false
	}
	return i+1 == len(cues) || !continuesPractice(cues[i], cues[i+1])
}

// A literal match can still be the first half of a clause or a name
// followed by its head noun in the next subtitle.
func clippedAnswer(cues []dto.SubtitleCueDTO, i int, answer string) bool {
	if i+1 >= len(cues) || !continuesPractice(cues[i], cues[i+1]) {
		return false
	}
	words := strings.Fields(answer)
	if len(words) < 3 || !strings.HasSuffix(" "+questionKey(cues[i].Text), " "+questionKey(answer)) {
		return false
	}
	before := strings.ToLower(words[len(words)-2])
	switch before {
	case "that", "whether", "because", "when", "while", "if":
		return true
	case "the", "a", "an":
		first, _ := utf8.DecodeRuneInString(words[len(words)-1])
		return unicode.IsUpper(first)
	}
	return false
}

const reasonGuidance = " First choose a complete answer from a single line. Ask what was revealed, how the reply changed, or which phrase signals a decision. Ask why only if that line explicitly connects the action to a reason. Include the causal marker (because, due to, so that) or purpose infinitive (to + verb) in the answer. Never infer a motive from a later response."

// For generated questions require an explicit link in the cited line.
// A dialogue turn that reports an event is not evidence of the speaker's motive.
func supportsGeneratedReason(q dto.LessonQuestion, quote string) bool {
	if !strings.HasPrefix(questionKey(q.Question), "why ") {
		return true
	}
	answer := questionKey(q.Options[q.CorrectIndex])
	line := " " + questionKey(quote) + " "
	if answer == "" || !strings.Contains(line, " "+answer+" ") {
		return false
	}
	for _, marker := range []string{"because", "due to", "thanks to", "so that", "in order to", "so as to", "owing to"} {
		if strings.HasPrefix(answer, marker+" ") || strings.Contains(line, " "+marker+" "+answer+" ") {
			return true
		}
	}
	return strings.HasPrefix(answer, "to ") && !strings.HasPrefix(answer, "to the ")
}

// A quote can be authentic yet only restate the premise of a why question.
func invalidReasonChoices(q dto.LessonQuestion) bool {
	stem := questionKey(q.Question)
	if !strings.HasPrefix(stem, "why ") {
		return false
	}
	for _, option := range q.Options {
		switch questionKey(option) {
		case "no reason", "i don t know", "i do not know", "not sure", "no idea", "yes", "no":
			return true
		}
	}
	normalize := func(text string) string {
		text = strings.ReplaceAll(strings.ToLower(text), "’", "'")
		words := extractNormalizedTokens(strings.ReplaceAll(text, "n't", " not"))
		kept := words[:0]
		for _, word := range words {
			if word != "really" && word != "actually" {
				kept = append(kept, word)
			}
		}
		return strings.Join(kept, " ")
	}
	answer := strings.Fields(normalize(q.Options[q.CorrectIndex]))
	if len(answer) > 0 {
		switch answer[0] {
		case "i", "we", "he", "she", "they", "you", "it":
			answer = answer[1:]
		}
	}
	return len(answer) >= 2 && strings.Contains(" "+normalize(q.Question)+" ", " "+strings.Join(answer, " ")+" ")
}

func choiceGuidance(level string) string {
	rules := lessonSectionRules["comprehension_questions"] + " Use self-contained phrases. Avoid a clause or name cut off by a subtitle break."
	switch level {
	case "C1", "C2":
		return rules + ` Both questions MUST start with "Which expression". Test a language function: how the speaker marks purpose, degree of certainty, perspective, emphasis or a contrast. Describe the function without naming the answer. Make all three alternatives expressions from the passage with different functions. Do not ask for a fact, location, action or procedural step.`
	case "B1", "B2":
		return rules + " Connect two details from the exchange. Distinguish the question a speaker asks from the event described in the reply." + reasonGuidance
	}
	return rules
}

package service

import (
	"regexp"
	"strings"
	"unicode"
	"unicode/utf8"

	"github.com/substreamedu/substreamedu-dictionary-service/internal/dto"
)

var recallStem = regexp.MustCompile(`(?i)^(how (many|much|long|often)|what (year|date|time|number)|who is named|which [a-z]+ should you|when did|where did)\b`)

// Apply the same constraints before grounding both the first draft and its repair.
// Missing sections remain eligible for the bounded repair pass.
func selectPractice(p *dto.LessonPlan) {
	switch p.Level {
	case "A1", "A2":
		kept := p.Vocabulary[:0]
		for _, v := range p.Vocabulary {
			switch strings.ToUpper(strings.TrimSpace(v.CEFR)) {
			case "B1", "B2", "C1", "C2":
				continue
			case "A2":
				if p.Level == "A1" {
					continue
				}
			}
			if len(strings.Fields(v.Word)) <= 3 && len(strings.Fields(v.Definition)) <= 10 {
				kept = append(kept, v)
			}
		}
		p.Vocabulary = kept
	case "C1", "C2":
		kept := p.ComprehensionQuestions[:0]
		for _, q := range p.ComprehensionQuestions {
			if !recallStem.MatchString(strings.TrimSpace(q.Question)) {
				kept = append(kept, q)
			}
		}
		p.ComprehensionQuestions = kept
	}
}

func sentenceEnd(s string) bool {
	return strings.HasSuffix(s, ".") || strings.HasSuffix(s, "!") || strings.HasSuffix(s, "?")
}

func continuesPractice(a, b dto.SubtitleCueDTO) bool {
	left, right := strings.TrimSpace(a.Text), strings.TrimSpace(b.Text)
	first, _ := utf8.DecodeRuneInString(right)
	return left != "" && right != "" && !sentenceEnd(left) && unicode.IsLower(first) &&
		a.End > a.Start && b.Start >= a.End && b.Start-a.End <= 0.8 &&
		!lessonSoundCaption.MatchString(left) && !lessonSoundCaption.MatchString(right) &&
		!strings.ContainsAny(left+right, "[]:♪") && !strings.HasPrefix(left, "-")
}

// Keep the verified cue and timestamp for playback. Expand only the displayed
// exercise and solution, and only if a complete short sentence fits.
func completePractice(p *dto.LessonPlan, cues []dto.SubtitleCueDTO) {
	for i := range p.GrammarFocus {
		g := &p.GrammarFocus[i]
		if g.CueRef == nil {
			continue
		}
		idx := g.CueRef.CueIndex
		if idx < 0 || idx >= len(cues) || strings.TrimSpace(cues[idx].Text) != g.ExampleFromVideo || g.ExampleFromVideo == "" {
			continue
		}
		lo, hi := idx, idx
		for lo > 0 && idx-lo < 2 && continuesPractice(cues[lo-1], cues[lo]) {
			lo--
		}
		for hi+1 < len(cues) && hi-lo < 2 && continuesPractice(cues[hi], cues[hi+1]) {
			hi++
		}
		if lo == hi {
			continue
		}
		parts := []string{}
		for _, c := range cues[lo : hi+1] {
			parts = append(parts, strings.TrimSpace(c.Text))
		}
		full := strings.Join(parts, " ")
		first, _ := utf8.DecodeRuneInString(full)
		if !unicode.IsUpper(first) || !sentenceEnd(full) || len(strings.Fields(full)) > 32 || strings.Contains(full, "___") {
			continue
		}
		parts[idx-lo] = g.ExerciseGapFill
		gap := strings.Join(parts, " ")
		if cueMatchesQuote(gap, g.ExerciseAnswer) || strings.Replace(gap, "___", g.ExerciseAnswer, 1) != full {
			continue
		}
		g.ExerciseGapFill = gap
		g.ExampleFromVideo = full
	}
}

var (
	modalSubject     = regexp.MustCompile(`^([Ww]ill|[Ww]ould|[Cc]an|[Cc]ould|[Ss]hould|[Mm]ust)\s+[A-Z]`)
	passiveLabel     = regexp.MustCompile(`(?i)\bpassive\b`)
	passiveAuxiliary = regexp.MustCompile(`(?i)\b(am|is|are|was|were|be|being|been|get|gets|got|getting)\b|['’](s|re|m)\b`)
)

// A model sometimes includes the subject of an inverted question in a modal
// gap. Narrow it before the uniqueness check. Reject unsupported full passives.
func practiceAnswer(g *dto.LessonGrammarPoint, text string) string {
	answer := strings.TrimSpace(g.ExerciseAnswer)
	if match := modalSubject.FindStringSubmatch(answer); match != nil && strings.HasSuffix(text, "?") && strings.Contains(text, answer) {
		answer = match[1]
	}
	if passiveLabel.MatchString(g.Pattern) && !strings.Contains(strings.ToLower(g.Pattern), "reduced") && !passiveAuxiliary.MatchString(text) {
		return ""
	}
	return answer
}

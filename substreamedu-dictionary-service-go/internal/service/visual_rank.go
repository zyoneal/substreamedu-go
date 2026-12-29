package service

import (
	"net/url"
	"strings"
	"unicode"
)

type pictureHit struct {
	URL    string `json:"webformatURL"`
	Tags   string `json:"tags"`
	Width  int    `json:"webformatWidth"`
	Height int    `json:"webformatHeight"`
}

func pictureTerms(text string) []string {
	return strings.FieldsFunc(strings.ToLower(text), func(r rune) bool { return !unicode.IsLetter(r) })
}

func bestCandidate(hits []pictureHit, query string, plan visualPlan) string {
	var best string
	high := 0
	for _, hit := range hits {
		u, err := url.Parse(hit.URL)
		if err != nil || u.Scheme != "https" || (u.Host != "pixabay.com" && u.Host != "cdn.pixabay.com") || u.User != nil {
			continue
		}
		if score := pictureScore(hit, query, plan); score > high {
			high, best = score, hit.URL
		}
	}
	return best
}

func pictureScore(hit pictureHit, query string, plan visualPlan) int {
	tags := " " + strings.Join(pictureTerms(hit.Tags), " ") + " "
	has := func(term string) bool {
		t := strings.Join(pictureTerms(term), " ")
		return t != "" && (strings.Contains(tags, " "+t+" ") || strings.Contains(tags, " "+t+"s "))
	}
	// Keep countable senses (a single strand, grain, etc.) specific even
	// when a broader fallback also matches a mass or texture.
	if strings.Contains(" "+plan.Query+" ", " single ") && !has("single") && !has("one") {
		return 0
	}
	for _, noise := range []string{"icon set", "collection", "collage", "sprite", "template", "wallpaper", "seamless", "pattern", "alphabet", "logo", "infographic", "clipart set", "bundle"} {
		if has(noise) {
			return 0
		}
	}
	for _, term := range plan.Exclude {
		if has(term) {
			return 0
		}
	}
	for _, term := range plan.Required {
		if !has(term) {
			return 0
		}
	}
	matches := 0
	terms := pictureTerms(query)
	for _, term := range terms {
		if has(term) {
			matches++
		}
	}
	if matches == 0 || (matches == 1 && len(terms) > 1 && len(plan.Required) == 0) {
		return 0
	}
	// At 52–76px only near-square compositions survive the crop.
	short, long := min(hit.Width, hit.Height), max(hit.Width, hit.Height)
	if short > 0 && long > short*2 {
		return 0
	}
	score := matches * 10
	if has(query) {
		score += 6
	}
	if short > 0 && long*4 <= short*5 {
		score += 3
	}
	return score
}

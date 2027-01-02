// Package parser turns subtitle files and YouTube captions into timed cues.
package parser

import (
	"math"
	"regexp"
	"strings"

	"github.com/substreamedu/substreamedu-media-service/internal/dto"
)

// rollingWordRegex matches the per-word timing that only YouTube's automatic VTT captions carry.
var rollingWordRegex = regexp.MustCompile(`<\d{2}:\d{2}:\d{2}\.\d{3}><c[.>]`)

func hasRollingCaptions(lines []string) bool {
	for _, line := range lines {
		if rollingWordRegex.MatchString(line) {
			return true
		}
	}
	return false
}

// parseRollingVtt reads captions that scroll through a two-line window. Each cue repeats the line
// of the cue before it on top and adds the new one below, with a 10 ms cue of the old line between them.
// Only the carried top line is dropped. A line spoken twice is a new bottom line and stays.
func parseRollingVtt(lines []string) []dto.SubtitleResponseDto {
	var subs []dto.SubtitleResponseDto
	var id int64 = 1
	var start, end, shown string
	var window []string
	shownUntil := -1

	flush := func() {
		if start == "" {
			return
		}
		fresh := window
		if len(window) > 0 && window[0] != "" && window[0] == shown && ParseTime(start, true) == shownUntil {
			fresh = window[1:]
			// The carried line is still on screen alone.
			until := ParseTime(end, true)
			if strings.Join(fresh, "") == "" && until > 0 && until <= math.MaxInt32 {
				subs[len(subs)-1].EndTimeMs = int32(until)
			}
		}
		addSub(&subs, &id, start, end, strings.Join(fresh, " "), true)

		shown = ""
		for _, line := range window {
			if line != "" {
				shown = line
			}
		}
		shownUntil = ParseTime(end, true)
		start, window = "", nil
	}

	for _, line := range lines {
		line = strings.TrimRight(line, "\r")
		if matches := vttTimeRegex.FindStringSubmatch(line); matches != nil {
			flush()
			start, end = matches[1], matches[2]
		} else if line == "" {
			flush()
		} else if start != "" {
			// A line of one space is an empty row of the window, not the end of the cue.
			window = append(window, CleanSubtitleText(line))
		}
	}
	flush()
	return subs
}

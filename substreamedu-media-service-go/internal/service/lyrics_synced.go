package service

import (
	"math"
	"regexp"
	"sort"
	"strconv"
	"strings"
)

const (
	// Enough for the different cuts of a song, and the answer stays small.
	maxTimedVersions = 8
	// Entries this close in length are made for the same recording.
	sameRecordingSeconds = 1.5
	// A text with less in common is a translation or a transliteration.
	minSharedWords = 0.6
	minTimedLines  = 4
)

var (
	lineTimeRegex = regexp.MustCompile(`^\s*\[(\d{1,3}):(\d{1,2}(?:[.:]\d{1,3})?)\]`)
	wordTimeRegex = regexp.MustCompile(`<\d{1,3}:\d{1,2}(?:[.:]\d{1,3})?>`)
)

// TimedLine is sung from the given second. An empty text is a pause.
type TimedLine struct {
	Text string  `json:"text"`
	At   float64 `json:"at"`
}

// TimedLyrics belong to a recording of this length in seconds: the same song
// starts at another moment in another video.
type TimedLyrics struct {
	Lines    []TimedLine `json:"lines"`
	Duration float64     `json:"duration"`
}

// timedVersions gives one timed text for every recording of the song, the most
// exact first.
func timedVersions(songs []lyricsCandidate) []TimedLyrics {
	if len(songs) == 0 {
		return nil
	}
	words := wordsOf(songs[0].PlainLyrics)
	var all []TimedLyrics
	for _, c := range songs {
		lines := withPauses(parseLRC(c.SyncedLyrics), c.PlainLyrics)
		if c.Duration <= 0 || len(lines) < minTimedLines || lines[len(lines)-1].At > c.Duration+sameRecordingSeconds {
			continue
		}
		if wordsOf(textOf(lines)).shareOf(words) >= minSharedWords {
			all = append(all, TimedLyrics{Lines: lines, Duration: c.Duration})
		}
	}

	var versions []TimedLyrics
	for len(all) > 0 && len(versions) < maxTimedVersions {
		var same, rest []TimedLyrics
		for _, v := range all {
			if math.Abs(v.Duration-all[0].Duration) <= sameRecordingSeconds {
				same = append(same, v)
			} else {
				rest = append(rest, v)
			}
		}
		versions = append(versions, typical(same))
		all = rest
	}
	return versions
}

// typical returns the version whose first words come at the middle moment:
// entries are made by hand, and a shifted one should not win.
func typical(versions []TimedLyrics) TimedLyrics {
	starts := make([]float64, len(versions))
	for i, v := range versions {
		starts[i] = v.start()
	}
	sort.Float64s(starts)
	middle := starts[(len(starts)-1)/2]
	for _, v := range versions {
		if v.start() == middle {
			return v
		}
	}
	return versions[0]
}

func (v TimedLyrics) start() float64 {
	for _, line := range v.Lines {
		if line.Text != "" {
			return line.At
		}
	}
	return 0
}

func textOf(lines []TimedLine) string {
	texts := make([]string, len(lines))
	for i, line := range lines {
		texts[i] = line.Text
	}
	return strings.Join(texts, "\n")
}

// withPauses puts the empty lines between verses back: timed texts often lack
// them. Nothing changes when the plain text has other words.
func withPauses(lines []TimedLine, plain string) []TimedLine {
	var full []TimedLine
	rows, next := strings.Split(plain, "\n"), 0
	for _, line := range lines {
		if line.Text == "" {
			full = append(full, line)
			continue
		}
		pause := false
		for next < len(rows) && strings.TrimSpace(rows[next]) == "" {
			pause = true
			next++
		}
		if next == len(rows) || strings.Join(strings.Fields(rows[next]), " ") != line.Text {
			return lines
		}
		next++
		if pause && len(full) > 0 && full[len(full)-1].Text != "" {
			full = append(full, TimedLine{At: line.At})
		}
		full = append(full, line)
	}
	return full
}

// parseLRC reads "[mm:ss.xx] words"; a repeated line may have several times.
func parseLRC(text string) []TimedLine {
	rows := strings.Split(text, "\n")
	lines := make([]TimedLine, 0, len(rows))
	for _, row := range rows {
		var times []float64
		for {
			m := lineTimeRegex.FindStringSubmatch(row)
			if m == nil {
				break
			}
			minutes, err := strconv.Atoi(m[1])
			seconds, secondsErr := strconv.ParseFloat(strings.Replace(m[2], ":", ".", 1), 64)
			if err == nil && secondsErr == nil {
				times = append(times, float64(minutes*60)+seconds)
			}
			row = row[len(m[0]):]
		}
		words := strings.Join(strings.Fields(wordTimeRegex.ReplaceAllString(row, " ")), " ")
		for _, at := range times {
			lines = append(lines, TimedLine{Text: words, At: math.Round(at*100) / 100})
		}
	}
	sort.SliceStable(lines, func(i, j int) bool { return lines[i].At < lines[j].At })
	return lines
}

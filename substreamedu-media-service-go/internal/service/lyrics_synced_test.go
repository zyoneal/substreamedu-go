package service

import (
	"strings"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestParseLRC(t *testing.T) {
	text := "[ar:Somebody]\n[00:12.345] one  two\r\n[01:05] \nno time\n[00:20.00][00:40:50]again\n[00:15.1]<00:15.10> by <00:15.60> word"
	assert.Equal(t, []TimedLine{
		{At: 12.35, Text: "one two"}, {At: 15.1, Text: "by word"}, {At: 20, Text: "again"}, {At: 40.5, Text: "again"}, {At: 65},
	}, parseLRC(text))
	assert.Empty(t, parseLRC(""))
}

func TestWithPauses(t *testing.T) {
	lines := []TimedLine{{At: 1, Text: "a"}, {At: 2, Text: "b"}, {At: 3}, {At: 4, Text: "c"}}
	assert.Equal(t, []TimedLine{{At: 1, Text: "a"}, {At: 2}, {At: 2, Text: "b"}, {At: 3}, {At: 4, Text: "c"}}, withPauses(lines, "a\n\nb\n\nc"))
	assert.Equal(t, lines, withPauses(lines, "a\n\nother\nc"))
	assert.Equal(t, lines, withPauses(lines, "a"))
}

// timed is a song with its lines sung every ten seconds from the start.
func timed(duration float64, start, words string) lyricsCandidate {
	lines := strings.Split(words, " ")
	synced := "[00:" + start + "]" + lines[0]
	for i, line := range lines[1:] {
		synced += "\n[00:" + string(rune('3'+i)) + "0.00]" + line
	}
	return lyricsCandidate{ArtistName: "Adele", TrackName: "Hello", Duration: duration, PlainLyrics: strings.Join(lines, "\n"), SyncedLyrics: synced}
}

func TestTimedVersions(t *testing.T) {
	const words = "first second third fourth"
	plain := timed(200, "01.00", words)
	plain.SyncedLyrics = ""
	got := timedVersions([]lyricsCandidate{
		plain,
		timed(200, "00.00", words),
		timed(200.4, "14.00", words),
		timed(367, "20.00", words),
		timed(199, "14.20", words),
		timed(45, "14.00", words),                     // ends before its last line
		timed(300, "14.00", "pervyi vtoroi tretii 4"), // transliteration
		timed(0, "14.00", words),
	})
	require.Len(t, got, 2)
	assert.Equal(t, 14.0, got[0].start(), "a shifted entry does not win")
	assert.Equal(t, 200.4, got[0].Duration)
	assert.Equal(t, 367.0, got[1].Duration)
	assert.Empty(t, timedVersions(nil))
}

func TestTimedVersionsAreLimited(t *testing.T) {
	songs := make([]lyricsCandidate, 0, maxTimedVersions+3)
	for i := range cap(songs) {
		songs = append(songs, timed(float64(100+10*i), "01.00", "a b c d"))
	}
	assert.Len(t, timedVersions(songs), maxTimedVersions)
}

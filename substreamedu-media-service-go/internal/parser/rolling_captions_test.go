package parser

import (
	"reflect"
	"strings"
	"testing"

	"github.com/substreamedu/substreamedu-media-service/internal/dto"
)

type cue struct {
	text       string
	start, end int32
}

func cuesOf(subs []dto.SubtitleResponseDto) []cue {
	cues := make([]cue, 0, len(subs))
	for _, s := range subs {
		cues = append(cues, cue{s.Text, s.StartTimeMs, s.EndTimeMs})
	}
	return cues
}

func assertCues(t *testing.T, vtt string, want []cue) {
	t.Helper()
	subs := ParseVtt(strings.Split(vtt, "\n"))
	if got := cuesOf(subs); !reflect.DeepEqual(got, want) {
		t.Fatalf("cues:\n got %+v\nwant %+v", got, want)
	}
	for i, s := range subs {
		if s.ID != int64(i+1) || s.Name != "Video Subtitle" {
			t.Errorf("cue %d has ID %d and name %q", i, s.ID, s.Name)
		}
	}
}

// The automatic captions of youtube.com/watch?v=yUdhPFXRFmM, in the layout yt-dlp saves.
const rollingVtt = `WEBVTT
Kind: captions
Language: en

00:00:07.120 --> 00:00:08.870 align:start position:0%
 
I<00:00:07.280><c> thought</c><00:00:07.520><c> I&#39;d</c><00:00:07.919><c> quickly</c><00:00:08.160><c> nip</c>

00:00:08.870 --> 00:00:08.880 align:start position:0%
I thought I&#39;d quickly nip
 

00:00:08.880 --> 00:00:10.709 align:start position:0%
I thought I&#39;d quickly nip
and<00:00:09.040><c> ask</c><00:00:09.280><c> a</c><00:00:09.519><c> question</c>

00:00:10.709 --> 00:00:10.719 align:start position:0%
and ask a question
 

00:00:10.719 --> 00:00:12.000 align:start position:0%
and ask a question
today?
`

func TestParseVtt_RollingCaptionsShowEachLineOnce(t *testing.T) {
	want := []cue{
		{"I thought I'd quickly nip", 7120, 8880},
		{"and ask a question", 8880, 10719},
		{"today?", 10719, 12000},
	}
	assertCues(t, rollingVtt, want)
	assertCues(t, strings.ReplaceAll(rollingVtt, "\n", "\r\n"), want)
}

func TestParseVtt_RollingCaptionsKeepSpokenRepeats(t *testing.T) {
	assertCues(t, `WEBVTT

00:00:01.000 --> 00:00:02.000
 
no<00:00:01.500><c> way</c>

00:00:02.000 --> 00:00:02.010
no way
 

00:00:02.010 --> 00:00:03.000
no way
no<00:00:02.500><c> way</c>

00:00:03.000 --> 00:00:03.010
no way
 

00:00:05.000 --> 00:00:06.000
 
no<00:00:05.500><c> way</c>

00:00:06.000 --> 00:00:07.000
 
no<00:00:06.500><c> way</c>

00:00:09.000 --> 00:00:10.000
no way
`, []cue{
		{"no way", 1000, 2010},
		{"no way", 2010, 3010},
		{"no way", 5000, 6000},
		{"no way", 6000, 7000},
		{"no way", 9000, 10000},
	})
}

func TestParseVtt_ManualCaptionsStayAsWritten(t *testing.T) {
	assertCues(t, `WEBVTT

00:00:01.000 --> 00:00:02.000
Never gonna give you up

00:00:02.000 --> 00:00:03.000
Never gonna give you up

00:00:03.000 --> 00:00:04.000
Never gonna give you up
<i>Never gonna let you down</i>
`, []cue{
		{"Never gonna give you up", 1000, 2000},
		{"Never gonna give you up", 2000, 3000},
		{"Never gonna give you up Never gonna let you down", 3000, 4000},
	})
}

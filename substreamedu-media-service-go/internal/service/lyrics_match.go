package service

import (
	"regexp"
	"sort"
	"strings"
	"unicode"

	"golang.org/x/text/unicode/norm"
)

const (
	unknownArtist = "unknown artist"
	// A song has to explain at least this share of the words that name the video.
	minCoverage = 0.5
	// A version that the video does not name ("Remix", "Live") loses to the plain song.
	otherVersionPenalty = 0.1
	longerTitleBonus    = 0.001
)

var (
	bracketsRegex   = regexp.MustCompile(`\([^()]*\)|\[[^\[\]]*\]|【[^】]*】`)
	featuringRegex  = regexp.MustCompile(`(?i)\s(?:feat|ft|featuring)(?:\.|\s).*$`)
	nextArtistRegex = regexp.MustCompile(`(?i)\s*[,;，、].*$|\s+(?:[/&+•×]|x|feat\.?|ft\.?|featuring)\s.*$`)
	versionRegex    = regexp.MustCompile(`(?i)\s[-–—]\s(?:\d{4}\s)?remaster.*$`)
)

// noiseWords describe a video, not a song. They may still belong to a title
// ("Video Games"), so a search without them comes only after the plain one.
var noiseWords = wordSet(`official music lyric lyrics video audio visualizer remaster remastered full hd hq 4k
	live karaoke version loop looped extended slowed reverb sped cover guitar piano tabs prod
	perform performs performed performing performance rehearsal hour min feat ft featuring with sub`)

// joiningWords are written or left out at will.
var joiningWords = wordSet("the and")

type wordsSet map[string]bool

func wordSet(text string) wordsSet {
	set := wordsSet{}
	for _, word := range strings.Fields(text) {
		set[word] = true
	}
	return set
}

func (s wordsSet) without(other wordsSet) wordsSet {
	rest := wordsSet{}
	for word := range s {
		if !other[word] {
			rest[word] = true
		}
	}
	return rest
}

func (s wordsSet) within(others ...wordsSet) bool {
	for word := range s {
		known := false
		for _, other := range others {
			known = known || other[word]
		}
		if !known {
			return false
		}
	}
	return true
}

// splitWords gives lower-case words without apostrophes and punctuation.
func splitWords(text string) []string {
	var b strings.Builder
	for _, r := range norm.NFC.String(strings.ToLower(text)) {
		switch {
		case unicode.IsLetter(r) || unicode.IsNumber(r):
			b.WriteRune(r)
		case unicode.Is(unicode.Mn, r) || r == '\'' || r == '’' || r == '`':
		default:
			b.WriteByte(' ')
		}
	}
	return strings.Fields(b.String())
}

// wordsOf gives the words to compare: accents are often left out in names.
func wordsOf(text string) wordsSet {
	plain := strings.Map(func(r rune) rune {
		if unicode.Is(unicode.Mn, r) {
			return -1
		}
		return r
	}, norm.NFKD.String(text))
	all := wordSet(strings.Join(splitWords(plain), " "))
	if rest := all.without(joiningWords); len(rest) > 0 {
		return rest
	}
	return all
}

// plainName removes what is written around a name: brackets, guests, remaster years.
func plainName(text string) string {
	plain := bracketsRegex.ReplaceAllString(text, " ")
	plain = featuringRegex.ReplaceAllString(plain, "")
	plain = strings.TrimSpace(versionRegex.ReplaceAllString(plain, ""))
	if len(splitWords(plain)) == 0 {
		return text
	}
	return plain
}

// lyricsRequest is what is known about a song: the name of its video and, when
// the song was searched for, the words of the visitor.
type lyricsRequest struct {
	artist, title, query string
}

func newLyricsRequest(artist, title, query string) lyricsRequest {
	artist = strings.TrimSpace(artist)
	if strings.EqualFold(artist, unknownArtist) {
		artist = ""
	}
	return lyricsRequest{artist: artist, title: strings.TrimSpace(title), query: strings.TrimSpace(query)}
}

// searches lists the texts to look for, the most exact first.
func (r lyricsRequest) searches() []string {
	title := plainName(r.title)
	name := splitWords(plainName(r.artist) + " " + title)
	query := splitWords(r.query)
	// LRCLIB wants every word, and a record rarely names all the artists.
	first := splitWords(firstArtist(r.artist) + " " + title)
	var list []string
	for _, words := range [][]string{name, first, withoutNoise(first), query, withoutNoise(query)} {
		text := strings.Join(words, " ")
		if text != "" && !contains(list, text) {
			list = append(list, text)
		}
	}
	return list
}

// firstArtist names the one the song is most often listed under.
func firstArtist(artist string) string {
	first := strings.TrimSpace(nextArtistRegex.ReplaceAllString(artist, ""))
	if len(splitWords(first)) == 0 {
		return plainName(artist)
	}
	return plainName(first)
}

func withoutNoise(words []string) []string {
	var rest []string
	for _, word := range words {
		if !noiseWords[word] {
			rest = append(rest, word)
		}
	}
	return rest
}

func contains(list []string, text string) bool {
	for _, item := range list {
		if item == text {
			return true
		}
	}
	return false
}

type lyricsCandidate struct {
	TrackName    string  `json:"trackName"`
	ArtistName   string  `json:"artistName"`
	PlainLyrics  string  `json:"plainLyrics"`
	SyncedLyrics string  `json:"syncedLyrics"`
	Duration     float64 `json:"duration"`
	Instrumental bool    `json:"instrumental"`
}

// matching returns the candidates that are the requested song, the most exact
// first. It may be empty: no lyrics are better than the lyrics of another song.
func (r lyricsRequest) matching(candidates []lyricsCandidate) []lyricsCandidate {
	video, query, named := wordsOf(r.artist+" "+r.title), wordsOf(r.query), wordsOf(r.artist)
	name := wordsOf(plainName(r.artist) + " " + plainName(r.title))
	if rest := name.without(noiseWords); len(rest) > 0 {
		name = rest
	}

	asked := query.without(noiseWords)

	type scored struct {
		lyricsCandidate
		score float64
	}
	var matched []scored
	for _, c := range candidates {
		if c.Instrumental || strings.TrimSpace(c.PlainLyrics) == "" {
			continue
		}
		title, artist := wordsOf(plainName(c.TrackName)), wordsOf(plainName(c.ArtistName))
		if len(title) == 0 || len(artist) == 0 || !title.within(video) || !artist.within(video, query) {
			continue
		}
		// What is left of the video name without its artists has to be the title.
		score := title.shareOf(name.without(artist).without(named.without(title)))
		// A long video name may hide the song, but then the visitor has named it too.
		if score < minCoverage {
			wanted := asked.without(artist)
			if len(wanted) == 0 || !title.within(query) || title.shareOf(wanted) < minCoverage {
				continue
			}
		}
		// Of two equal ones the longer title is the more exact.
		score += longerTitleBonus * float64(len(title))
		if !wordsOf(c.TrackName).within(video, artist) {
			score -= otherVersionPenalty
		}
		matched = append(matched, scored{c, score})
	}
	sort.SliceStable(matched, func(i, j int) bool { return matched[i].score > matched[j].score })
	songs := make([]lyricsCandidate, len(matched))
	for i, m := range matched {
		songs[i] = m.lyricsCandidate
	}
	return songs
}

// shareOf tells which part of the given words is in the set, all of nothing being 1.
func (s wordsSet) shareOf(words wordsSet) float64 {
	if len(words) == 0 {
		return 1
	}
	return float64(len(words)-len(words.without(s))) / float64(len(words))
}

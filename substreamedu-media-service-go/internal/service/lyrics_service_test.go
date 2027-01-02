package service

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"sync/atomic"
	"testing"

	"github.com/redis/go-redis/v9"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"go.uber.org/zap"
)

func song(artist, title string) lyricsCandidate {
	return lyricsCandidate{ArtistName: artist, TrackName: title, PlainLyrics: "words of " + artist + " in " + title}
}

func TestLyricsRequestMatching(t *testing.T) {
	silent := lyricsCandidate{ArtistName: "John Lennon", TrackName: "Imagine", Instrumental: true}
	empty := lyricsCandidate{ArtistName: "John Lennon", TrackName: "Imagine"}
	tests := []struct {
		name                 string
		artist, title, query string
		candidates           []lyricsCandidate
		want                 int // -1: none
	}{
		{"skips results without words", "John Lennon", "Imagine", "", []lyricsCandidate{silent, empty, song("John Lennon", "John Lennon - Imagine")}, 2},
		{"rejects another song of the artist", "John Mellencamp", "Small Town", "", []lyricsCandidate{song("John Mellencamp", "Pink Houses")}, -1},
		{"rejects the same title of an unknown artist", "Unknown Artist", "Yesterday", "yesterday", []lyricsCandidate{song("Imagine Dragons", "Yesterday")}, -1},
		{"rejects a title that is only a part", "Katy Perry", "Hot N Cold", "katy perry hot n cold", []lyricsCandidate{song("Katy Perry", "Hot")}, -1},
		{"rejects a self-titled song", "Queen", "Somebody to Love", "queen", []lyricsCandidate{song("Queen", "Queen")}, -1},
		{"rejects the searched song under another video", "Adele", "Skyfall", "adele hello", []lyricsCandidate{song("Adele", "Hello")}, -1},
		{"takes the artist from the query", "Unknown Artist", "Between The Bars", "elliott smith between the bars", []lyricsCandidate{song("The Civil Wars", "Between the Bars"), song("Elliott Smith", "Between the Bars")}, 1},
		{"finds a song in a long video name", "", "The dark message behind Blinding Lights and its story", "blinding lights the weeknd", []lyricsCandidate{song("The Weeknd", "Blinding Lights")}, 0},
		{"reads swapped names", "Someone Like You", "Adele", "", []lyricsCandidate{song("Adele", "Someone Like You")}, 0},
		{"accepts one artist of a duet", "Jason Mraz & Colbie Caillat", "Lucky", "", []lyricsCandidate{song("Jason Mraz", "Lucky")}, 0},
		{"ignores accents and apostrophes", "Beyonce", "Dont Hurt Yourself", "", []lyricsCandidate{song("Beyoncé", "Don’t Hurt Yourself")}, 0},
		{"keeps noise words of a real title", "Lana Del Rey", "Video Games (Official Video)", "", []lyricsCandidate{song("Lana Del Rey", "Games"), song("Lana Del Rey", "Video Games")}, 1},
		{"finds a title with noise words in a long name", "Lana Del Rey", "Video Games Live On BBC's Radio 1", "lana del rey video games", []lyricsCandidate{song("Lana Del Rey", "Video Games")}, 0},
		{"prefers the plain song to a remix", "Daft Punk", "Get Lucky (Official Audio)", "", []lyricsCandidate{song("Daft Punk", "Get Lucky (Club Remix)"), song("Daft Punk", "Get Lucky")}, 1},
		{"compares Cyrillic names", "Океан Ельзи", "Обійми (Official Video)", "", []lyricsCandidate{song("Океан Ельзи", "Обійми")}, 0},
		{"finds nothing for a name without words", "", "🎵", "", []lyricsCandidate{song("Adele", "Hello")}, -1},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got := newLyricsRequest(tt.artist, tt.title, tt.query).matching(tt.candidates)
			if tt.want < 0 {
				assert.Empty(t, got)
				return
			}
			require.NotEmpty(t, got)
			assert.Equal(t, tt.candidates[tt.want], got[0])
		})
	}
}

func TestLyricsRequestSearches(t *testing.T) {
	assert.Equal(t, []string{"queen bohemian rhapsody 1981 live video full hd", "queen bohemian rhapsody 1981", "bohemian rhapsody queen official video", "bohemian rhapsody queen"},
		newLyricsRequest("Queen", "Bohemian Rhapsody 1981 Live Video Full HD", "bohemian rhapsody queen official video").searches())
	assert.Equal(t, []string{"eminem love the way you lie"},
		newLyricsRequest("Eminem", "Love The Way You Lie ft. Rihanna", "").searches())
	assert.Equal(t, []string{"yesterday"}, newLyricsRequest("Unknown Artist", "Yesterday (Remastered 2009)", "").searches())
	// A record rarely names all the artists.
	assert.Equal(t, []string{"girl in red marie ulven girls", "girl in red girls"}, newLyricsRequest("girl in red, Marie Ulven", "girls", "").searches())
	// A word of the title that looks like noise is kept while the visitor's words are tried.
	assert.Contains(t, newLyricsRequest("Lana Del Rey", "Video Games Live On BBC Radio 1", "lana del rey video games").searches(), "lana del rey video games")
	// LRCLIB does not find a word whose letters were changed.
	assert.Equal(t, []string{"океан ельзи обійми"}, newLyricsRequest("Океан Ельзи", "Обійми", "океан ельзи обійми").searches())
	assert.Empty(t, newLyricsRequest("", "🎵", "").searches())
}

func TestFirstArtist(t *testing.T) {
	for artist, want := range map[string]string{
		"Simon & Garfunkel":           "Simon",
		"Rammstein x Океан Ельзи":     "Rammstein",
		"Ayase / YOASOBI":             "Ayase",
		"The Script feat. will.i.am":  "The Script",
		"Cedric Gervais,Chris Willis": "Cedric Gervais",
		"AC/DC":                       "AC/DC",
		"Charli xcx":                  "Charli xcx",
		"Florence + The Machine":      "Florence",
		"& Friends":                   "& Friends",
		"Jain":                        "Jain",
	} {
		assert.Equal(t, want, firstArtist(artist))
	}
}

// lyricsSources stands for both sources; each handler may be nil.
func lyricsSources(t *testing.T, rdb *redis.Client, lrclib, ovh http.HandlerFunc) *LyricsService {
	t.Helper()
	serve := func(h http.HandlerFunc) string {
		if h == nil {
			h = func(http.ResponseWriter, *http.Request) { t.Error("unexpected request") }
		}
		srv := httptest.NewServer(h)
		t.Cleanup(srv.Close)
		return srv.URL
	}
	s := NewLyricsService(rdb, zap.NewNop())
	s.lrclibURL, s.lyricsOvhURL = serve(lrclib), serve(ovh)
	return s
}

func answer(body any) http.HandlerFunc {
	return func(w http.ResponseWriter, _ *http.Request) { _ = json.NewEncoder(w).Encode(body) }
}

func refuse(code int) http.HandlerFunc {
	return func(w http.ResponseWriter, _ *http.Request) { w.WriteHeader(code) }
}

func TestGetLyricsNotFoundIsNotAnError(t *testing.T) {
	s := lyricsSources(t, nil, answer([]lyricsCandidate{}), nil)
	res, err := s.GetLyrics(context.Background(), "Nobody", "Nothing", "")
	assert.NoError(t, err)
	assert.Nil(t, res)
}

func TestGetLyricsRetriesALimitedRequest(t *testing.T) {
	var calls atomic.Int32
	s := lyricsSources(t, nil, func(w http.ResponseWriter, r *http.Request) {
		if calls.Add(1) < lrclibAttempts {
			w.WriteHeader(http.StatusTooManyRequests)
			return
		}
		answer([]lyricsCandidate{song("Adele", "Hello")})(w, r)
	}, nil)
	res, err := s.GetLyrics(context.Background(), "Adele", "Hello", "")
	require.NoError(t, err)
	require.NotNil(t, res)
	assert.Equal(t, "lrclib", res.Source)
}

func TestGetLyricsReportsAFailedSource(t *testing.T) {
	s := lyricsSources(t, nil, refuse(http.StatusBadGateway), refuse(http.StatusNotFound))
	res, err := s.GetLyrics(context.Background(), "Adele", "Hello", "")
	assert.Nil(t, res)
	assert.True(t, errors.Is(err, ErrLyricsUnavailable))
}

func TestGetLyricsFallsBackOnlyToTheNamedSong(t *testing.T) {
	for text, found := range map[string]bool{"born in a small town": true, "Title: Smalltown, another song": false} {
		s := lyricsSources(t, nil, refuse(http.StatusForbidden), answer(map[string]string{"lyrics": text}))
		res, err := s.GetLyrics(context.Background(), "John Mellencamp", "Small Town", "")
		assert.Equal(t, found, res != nil, text)
		assert.Equal(t, found, err == nil, text)
	}
}

// memoryRedis answers GET and SET without a server.
type memoryRedis map[string]string

func (m memoryRedis) DialHook(next redis.DialHook) redis.DialHook { return next }
func (m memoryRedis) ProcessPipelineHook(next redis.ProcessPipelineHook) redis.ProcessPipelineHook {
	return next
}
func (m memoryRedis) ProcessHook(redis.ProcessHook) redis.ProcessHook {
	return func(_ context.Context, cmd redis.Cmder) error {
		key := cmd.Args()[1].(string)
		if get, ok := cmd.(*redis.StringCmd); ok {
			value, known := m[key]
			if !known {
				return redis.Nil
			}
			get.SetVal(value)
			return nil
		}
		m[key] = string(cmd.Args()[2].([]byte))
		return nil
	}
}

func TestGetLyricsRemembersOnlyFoundLyrics(t *testing.T) {
	rdb := redis.NewClient(&redis.Options{})
	defer rdb.Close()
	rdb.AddHook(memoryRedis{})
	var calls atomic.Int32
	candidates := []lyricsCandidate{}
	s := lyricsSources(t, rdb, func(w http.ResponseWriter, r *http.Request) {
		calls.Add(1)
		answer(candidates)(w, r)
	}, nil)
	get := func(artist string) *LyricsResponse {
		res, err := s.GetLyrics(context.Background(), artist, "Hello", "")
		require.NoError(t, err)
		return res
	}
	assert.Nil(t, get("Adele"))
	candidates = []lyricsCandidate{song("Adele", "Hello")}
	first := get("Adele")
	require.NotNil(t, first)
	assert.Equal(t, first, get("ADELE"))
	assert.EqualValues(t, 2, calls.Load())
}

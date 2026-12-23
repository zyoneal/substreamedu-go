package client

import (
	"context"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestSTTClient_Transcribe(t *testing.T) {
	t.Run("success with codec-qualified audio/webm", func(t *testing.T) {
		var gotAuth, gotModel, gotLang string
		var gotFileSize int

		srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			assert.Equal(t, "/audio/transcriptions", r.URL.Path)
			gotAuth = r.Header.Get("Authorization")
			require.NoError(t, r.ParseMultipartForm(4<<20))
			gotModel = r.FormValue("model")
			gotLang = r.FormValue("language")
			f, _, err := r.FormFile("file")
			require.NoError(t, err)
			defer f.Close()
			b, err := io.ReadAll(f)
			require.NoError(t, err)
			gotFileSize = len(b)

			w.Header().Set("Content-Type", "application/json")
			_, _ = w.Write([]byte(`{"duration":2.5,"text":"  We cannot put off this deadline.  "}`))
		}))
		defer srv.Close()

		c := NewSTTClient("test-groq-key", srv.URL, srv.Client(), nil)
		text, err := c.Transcribe(context.Background(), []byte("fake-webm-bytes"), "clip.webm", "audio/webm;codecs=opus", "en")
		require.NoError(t, err)
		assert.Equal(t, "We cannot put off this deadline.", text)
		assert.Equal(t, "Bearer test-groq-key", gotAuth)
		assert.Equal(t, DefaultSTTModel, gotModel)
		assert.Equal(t, "en", gotLang)
		assert.Equal(t, len("fake-webm-bytes"), gotFileSize)
	})

	t.Run("rejects missing API key", func(t *testing.T) {
		c := NewSTTClient("", "https://example.com", nil, nil)
		_, err := c.Transcribe(context.Background(), []byte("abc"), "a.webm", "audio/webm", "en")
		assert.True(t, errors.Is(err, ErrSTTNotConfigured))
	})

	t.Run("rejects empty audio", func(t *testing.T) {
		c := NewSTTClient("key", "https://example.com", nil, nil)
		_, err := c.Transcribe(context.Background(), nil, "a.webm", "audio/webm", "en")
		assert.True(t, errors.Is(err, ErrAudioEmpty))
	})

	t.Run("rejects oversized audio > 2 MB", func(t *testing.T) {
		c := NewSTTClient("key", "https://example.com", nil, nil)
		big := make([]byte, MaxAudioBytes+1)
		_, err := c.Transcribe(context.Background(), big, "big.webm", "audio/webm", "en")
		assert.True(t, errors.Is(err, ErrAudioTooLarge))
	})

	t.Run("rejects unsupported MIME type", func(t *testing.T) {
		c := NewSTTClient("key", "https://example.com", nil, nil)
		_, err := c.Transcribe(context.Background(), []byte("abc"), "evil.exe", "application/octet-stream", "en")
		assert.True(t, errors.Is(err, ErrUnsupportedAudioType))
	})

	t.Run("returns ErrEmptyTranscript on blank whisper response", func(t *testing.T) {
		srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
			w.Header().Set("Content-Type", "application/json")
			_, _ = w.Write([]byte(`{"duration":2.5,"text":"   "}`))
		}))
		defer srv.Close()

		c := NewSTTClient("key", srv.URL, srv.Client(), nil)
		_, err := c.Transcribe(context.Background(), []byte("silence"), "a.ogg", "audio/ogg", "en")
		assert.True(t, errors.Is(err, ErrEmptyTranscript))
	})
}

func TestVoiceDuration(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.FormValue("response_format") != "verbose_json" {
			t.Error("missing timing request")
		}
		_, _ = w.Write([]byte(`{"text":"too long","duration":30.1}`))
	}))
	defer srv.Close()
	c := NewSTTClient("test-key", srv.URL, srv.Client(), nil)
	if _, err := c.Transcribe(t.Context(), []byte("test"), "clip.webm", "audio/webm", "en"); err == nil {
		t.Fatal("accepted long recording")
	}
}

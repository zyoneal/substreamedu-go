package client

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"io"
	"mime/multipart"
	"net/http"
	"net/textproto"
	"strings"
	"time"

	json "github.com/goccy/go-json"
	"github.com/sony/gobreaker"
)

const (
	// MaxAudioBytes enforces the Spec 130 2 MB audio upload ceiling.
	MaxAudioBytes = 2 << 20
	// DefaultSTTModel uses Groq's fast multilingual Whisper model.
	DefaultSTTModel = "whisper-large-v3-turbo"
	// DefaultSTTTimeout bounds synchronous Whisper API latency per GOTCHAS.md (<= 10s).
	DefaultSTTTimeout = 10 * time.Second
)

// Speech-to-text validation and provider sentinel errors.
var (
	ErrSTTNotConfigured     = errors.New("speech-to-text provider is not configured")
	ErrAudioTooLong         = errors.New("recording exceeds 30 seconds")
	ErrAudioTooLarge        = errors.New("audio exceeds 2 MB limit")
	ErrAudioEmpty           = errors.New("audio payload is empty")
	ErrUnsupportedAudioType = errors.New("unsupported audio MIME type")
	ErrEmptyTranscript      = errors.New("no speech detected in audio")
)

var allowedAudioMIMEs = map[string]string{
	"audio/webm":  ".webm",
	"video/webm":  ".webm",
	"audio/ogg":   ".ogg",
	"audio/mp4":   ".m4a",
	"audio/m4a":   ".m4a",
	"audio/x-m4a": ".m4a",
	"audio/mpeg":  ".mp3",
	"audio/wav":   ".wav",
	"audio/x-wav": ".wav",
}

// NormalizeAudioMIME strips codec parameters (e.g. "audio/webm;codecs=opus" -> "audio/webm")
// and checks whether the base MIME type is accepted.
func NormalizeAudioMIME(contentType string) (string, string, bool) {
	base := strings.ToLower(strings.TrimSpace(strings.Split(contentType, ";")[0]))
	ext, ok := allowedAudioMIMEs[base]
	return base, ext, ok
}

// STTClient transcribes short learner voice clips via an OpenAI-compatible Whisper endpoint.
type STTClient struct {
	httpClient *http.Client
	breaker    *gobreaker.CircuitBreaker
	apiKey     string
	baseURL    string
	model      string
}

// NewSTTClient constructs an STTClient backed by Groq Whisper by default.
func NewSTTClient(apiKey, baseURL string, httpClient *http.Client, breaker *gobreaker.CircuitBreaker) *STTClient {
	if baseURL == "" {
		baseURL = "https://api.groq.com/openai/v1"
	}
	if httpClient == nil {
		httpClient = &http.Client{Timeout: DefaultSTTTimeout}
	}
	return &STTClient{
		apiKey:     strings.TrimSpace(apiKey),
		baseURL:    strings.TrimRight(baseURL, "/"),
		model:      DefaultSTTModel,
		httpClient: httpClient,
		breaker:    breaker,
	}
}

type whisperResponse struct {
	Text     string  `json:"text"`
	Duration float64 `json:"duration"`
}

// Transcribe validates the audio payload and returns the trimmed speech transcript.
func (c *STTClient) Transcribe(ctx context.Context, audio []byte, filename, contentType, language string) (string, error) {
	if c == nil || c.apiKey == "" {
		return "", ErrSTTNotConfigured
	}
	if len(audio) == 0 {
		return "", ErrAudioEmpty
	}
	if len(audio) > MaxAudioBytes {
		return "", ErrAudioTooLarge
	}

	baseMIME, ext, ok := NormalizeAudioMIME(contentType)
	if !ok {
		return "", fmt.Errorf("%w: %s", ErrUnsupportedAudioType, contentType)
	}
	if strings.TrimSpace(filename) == "" {
		filename = "voice" + ext
	}

	var body bytes.Buffer
	writer := multipart.NewWriter(&body)

	h := make(textproto.MIMEHeader)
	h.Set("Content-Disposition", fmt.Sprintf(`form-data; name="file"; filename="%s"`, sanitizeFilename(filename)))
	h.Set("Content-Type", baseMIME)
	part, err := writer.CreatePart(h)
	if err != nil {
		return "", fmt.Errorf("failed creating audio multipart part: %w", err)
	}
	if _, err := part.Write(audio); err != nil {
		return "", fmt.Errorf("failed writing audio payload: %w", err)
	}
	if err := writer.WriteField("model", c.model); err != nil {
		return "", err
	}
	if err := writer.WriteField("response_format", "verbose_json"); err != nil {
		return "", err
	}
	if lang := strings.TrimSpace(language); lang != "" && len(lang) <= 5 {
		if err := writer.WriteField("language", strings.ToLower(lang)); err != nil {
			return "", err
		}
	}
	if err := writer.Close(); err != nil {
		return "", err
	}

	reqCtx, cancel := context.WithTimeout(ctx, DefaultSTTTimeout)
	defer cancel()

	endpoint := c.baseURL + "/audio/transcriptions"
	exec := func() (interface{}, error) {
		req, err := http.NewRequestWithContext(reqCtx, http.MethodPost, endpoint, bytes.NewReader(body.Bytes()))
		if err != nil {
			return "", err
		}
		req.Header.Set("Authorization", "Bearer "+c.apiKey)
		req.Header.Set("Content-Type", writer.FormDataContentType())

		resp, err := c.httpClient.Do(req)
		if err != nil {
			return "", err
		}
		defer func() {
			if closeErr := resp.Body.Close(); closeErr != nil {
				// Response body already consumed; ignore close error.
				return
			}
		}()

		respBytes, err := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
		if err != nil {
			return "", err
		}
		if resp.StatusCode != http.StatusOK {
			return "", fmt.Errorf("STT provider returned HTTP %d: %s", resp.StatusCode, strings.TrimSpace(string(respBytes)))
		}

		var parsed whisperResponse
		if err := json.Unmarshal(respBytes, &parsed); err != nil {
			return "", fmt.Errorf("failed decoding STT response: %w", err)
		}
		if parsed.Duration > 30 {
			return "", ErrAudioTooLong
		}
		if parsed.Duration <= 0 {
			return "", errors.New("transcription provider omitted recording duration")
		}
		text := strings.TrimSpace(parsed.Text)
		if text == "" {
			return "", ErrEmptyTranscript
		}
		return text, nil
	}

	if c.breaker != nil {
		res, err := c.breaker.Execute(exec)
		if err != nil {
			return "", err
		}
		text, ok := res.(string)
		if !ok {
			return "", fmt.Errorf("unexpected STT response type %T", res)
		}
		return text, nil
	}

	res, err := exec()
	if err != nil {
		return "", err
	}
	text, ok := res.(string)
	if !ok {
		return "", fmt.Errorf("unexpected STT response type %T", res)
	}
	return text, nil
}

func sanitizeFilename(name string) string {
	name = strings.ReplaceAll(name, `"`, "")
	name = strings.ReplaceAll(name, "\r", "")
	name = strings.ReplaceAll(name, "\n", "")
	if name == "" {
		return "voice.webm"
	}
	return name
}

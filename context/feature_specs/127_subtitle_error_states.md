# 127. P0-06 — separate missing subtitles from fetch and processing errors

## Acceptance criteria

- Define explicit YouTube subtitle fetch states across `substreamedu-media-service-go` and `substreamedu-frontend`: `loading`, `ready`, `no_track`, `transient_error`, and `processing_error`.
- Preserve all four curated demo videos (`hsUkTQ1YTOQ`, `d9gkFenaKFs`, `BnRub9D5Ch8`, `b5DOQ7iOzO4`) working via embedded/static presets without hitting upstream extractors.
- Stop collapsing fetcher errors in `YouTubeTranscriptClient.FetchTranscript` and `SubtitleService.GetSubtitlesForYoutubeVideo` into an empty `200 OK` list.
  - `ready`: `200 OK`, `X-Subtitle-Status: ready`, `data: SubtitleResponseDto[]`.
  - `no_track`: `200 OK`, `X-Subtitle-Status: no_track`, `data: []`.
  - `transient_error`: `503 Service Unavailable`, `X-Subtitle-Status: transient_error`, `{ success: false, code: "SUBTITLES_TRANSIENT_ERROR", retryable: true }`.
  - `processing_error`: `422 Unprocessable Entity`, `X-Subtitle-Status: processing_error`, `{ success: false, code: "SUBTITLES_PROCESSING_ERROR", retryable: false }`.
- Guarantee rolling/separate deployment compatibility: old clients still receive an array on `200` and error on `503`/`422`; new clients gracefully handle old backends without `X-Subtitle-Status` or `code`.
- Track Prometheus fetch outcomes separately for curated demos (`source="demo"`) vs arbitrary videos (`source="youtube"`).
- In `VideoPlayer` / `SubtitleOverlay` / `useVideoSubtitles`:
  - Show a **Retry** action for `transient_error` that re-fetches subtitles without resetting video playback position.
  - Show an **Upload SRT/VTT** action and alternative-material guidance for `no_track` and `processing_error`, preserving current video position.
  - Never cache failed or empty YouTube subtitle fetches in `sessionStorage`.
- Rollback: removing `X-Subtitle-Status` / `code` keeps `200` array responses compatible; clients fall back to HTTP status classification.

## Allowed files

- `context/feature_specs/127_subtitle_error_states.md`
- `context/api_specs/media_service.yaml`
- `docs/PRODUCT_ROADMAP.md`
- `substreamedu-media-service-go/internal/dto/dto.go`
- `substreamedu-media-service-go/internal/client/youtube_transcript.go`
- `substreamedu-media-service-go/internal/service/subtitle_service.go`
- `substreamedu-media-service-go/internal/service/subtitle_service_test.go`
- `substreamedu-media-service-go/internal/handler/media_handler.go`
- `substreamedu-media-service-go/internal/handler/media_handler_test.go`
- `substreamedu-frontend/src/services/SubtitleService.ts`
- `substreamedu-frontend/src/services/SubtitleService.test.ts`
- `substreamedu-frontend/src/components/VideoPage/hooks/useVideoSubtitles.ts`
- `substreamedu-frontend/src/components/VideoPage/hooks/useVideoSubtitles.test.ts`
- `substreamedu-frontend/src/components/VideoPage/components/SubtitleOverlay.tsx`
- `substreamedu-frontend/src/components/VideoPage/components/SubtitleOverlay.test.tsx`
- `substreamedu-frontend/src/components/VideoPage/VideoPlayer.tsx`

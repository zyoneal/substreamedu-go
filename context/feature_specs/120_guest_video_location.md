# 120. Preserve video location on guest save (P0-02)

Capture the selected subtitle's actual start and context, including repeated lines.
Reuse the existing guest draft fields videoUrl and timecode and submit them as
sourceUrl and timestampSec on login. Do not infer the origin from another tab or
the last played video. Preserve zero, round down fractional seconds, and keep
local file timestamps without a persistent blob link. Retain the draft on failure.

A dictionary link must seek the matching YouTube or direct video even after a
different video was played. Test both players, legacy drafts, repeated text,
non-video drafts and retry. Keep the API, database and scheduling unchanged.

## Allowed files

- `context/feature_specs/120_guest_video_location.md`
- `docs/PRODUCT_ROADMAP.md`
- `substreamedu-frontend/src/components/VideoPage/VideoPlayer.tsx`
- `substreamedu-frontend/src/components/VideoPage/hooks/useSubtitleTranslation.ts`
- `substreamedu-frontend/src/components/VideoPage/hooks/useVideoWordSave.test.tsx`
- `substreamedu-frontend/src/components/VideoPage/hooks/useVideoSubtitles.ts`
- `substreamedu-frontend/src/components/VideoPage/hooks/useVideoSubtitles.test.ts`
- `substreamedu-frontend/src/components/VideoPage/hooks/useVideoPlayer.ts`
- `substreamedu-frontend/src/components/VideoPage/hooks/useVideoPlayer.test.ts`
- `substreamedu-frontend/src/components/VideoPage/utils/subtitleTranslationUtils.ts`
- `substreamedu-frontend/src/components/VideoPage/utils/subtitleTranslationUtils.test.ts`
- `substreamedu-frontend/src/hooks/useDictionary.ts`
- `substreamedu-frontend/src/hooks/usePendingWordAutoSave.ts`
- `substreamedu-frontend/src/services/GuestLimitService.ts`
- `substreamedu-frontend/src/utils/videoTimestampUtils.ts`

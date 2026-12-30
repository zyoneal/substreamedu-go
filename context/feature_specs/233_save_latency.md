# 233 · Saving vocabulary while studying

Status: Implemented

## Context & Problem Statement

A 64 ms save appeared to take two seconds on pasted text. Chrome reproduced the same stall in songs with 707 words and 10,000 dictionary entries. Video also searches every entry on each cue. The book reader prepares every page on a save. All three and the subtitle reader download the dictionary again after a successful save, twice for books.

## Requirements & Architecture

Keep the existing translation and save endpoints, timecodes, guest and limit handling, SRS tiers, tooltips and failure recovery. No changes to contracts, dependencies, data storage or migrations. Reverting the frontend changes restores the previous implementation.

1. Delaying highlighting with a timer or worker leaves repeated scanning and redundant requests in place. A worker also needs stale response handling and its own lexicon.
2. Reuse the local morphology index, compute video candidates per cue and render only book pages requested by the flip component. Update the loaded lightweight dictionary from the confirmed response and retain server refresh as a fallback. Choose this option for bounded work per interaction and testable matching and cache behavior.

The dictionary continues to own persistence and deduplication. Do not report success before confirmation. A failed save removes its temporary changes. Reuse the lightweight view on study pages. Keep other dictionary queries invalidated. Lesson vocabulary already indexes by word and deferred login saves have no text matching loop.

## Allowed files

- `context/feature_specs/233_save_latency.md`
- `context/progress_tracker.md`
- `substreamedu-frontend/src/hooks/useDictionary.ts`
- `substreamedu-frontend/src/hooks/useDictionary.test.tsx`
- `substreamedu-frontend/src/hooks/useWordHighlights.ts`
- `substreamedu-frontend/src/utils/englishMorphology.ts`
- `substreamedu-frontend/src/utils/dictionaryHighlights.ts`
- `substreamedu-frontend/src/components/shared/HighlightedText.tsx`
- `substreamedu-frontend/src/components/TextPasteHighlighter/text.logic*.ts`
- `substreamedu-frontend/src/components/TextPasteHighlighter/TextPasteHighlighter*.tsx`
- `substreamedu-frontend/src/components/SongsPage/SongSearchPlayer*.tsx`
- `substreamedu-frontend/src/components/SubtitleViewer/SubtitleViewer*.tsx`
- `substreamedu-frontend/src/components/BooksPage/components/BookContent.tsx`
- `substreamedu-frontend/src/components/BooksPage/BookReaderPage.test.tsx`
- `substreamedu-frontend/src/components/VideoPage/VideoPlayer.tsx`
- `substreamedu-frontend/src/components/VideoPage/utils/subtitleHighlightUtils*.tsx`
- `substreamedu-frontend/src/components/VideoPage/room/room.logic*.ts`

## Acceptance Criteria

- Test indexed matching, inflections, phrase priority, merged translations, escaped text and hover stability. Repeated cues and saves must avoid full per-term searches. Test that hidden chapters skip token rendering.
- Check dictionary cache insertion, updates and error handling. Time the click, POST, highlight and saved state in Chrome with synthetic content, a large dictionary and a fixed delay. Exercise failure and retry, then run verify.sh, local smoke and browser E2E.

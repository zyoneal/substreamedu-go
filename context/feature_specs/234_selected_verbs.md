# 234 · Selected verbs in context

Status: Implemented

## Context & Problem Statement

Selecting “love” inside “She loved him.” expands the browser selection to “loved”. Selecting a later occurrence may supply the first sentence containing “love”. Video also requests exact tense even for single verbs.

## Requirements & Architecture

Keep the explicit selection. Resolve context at the range within the current sentence, lyric, paragraph or cue. For single English verbs, show and save a confirmed dictionary form with a contextual infinitive, definition and pronunciation. Keep the original sentence, source location, distinct noun senses, phrases and whole-sentence translation. Keep single taps working.

1. Stripping suffixes in each reader is local but conflates nouns and verbs and loses spelling changes and irregular verbs.
2. Use the existing single-word translation mode and existing linguistic.lemma field, validate the source verb against local morphology and share the logic across readers. This option keeps one lookup, uses sentence meaning and allows tests at both boundaries.

No new endpoints, DTO fields, dependencies, tables or migrations. Use a new cache namespace for revised word prompts. Preserve retries and save confirmation. Older responses can retain the selected spelling. Deploy the dictionary and frontend together or roll back the code to revert.

## Allowed files

- `context/feature_specs/234_selected_verbs.md`
- `context/progress_tracker.md`
- `substreamedu-dictionary-service-go/internal/service/ai_prompts.go`
- `substreamedu-dictionary-service-go/internal/service/ai_prompts_test.go`
- `substreamedu-dictionary-service-go/internal/service/ai_service.go`
- `substreamedu-frontend/src/services/SubtitleService.ts`
- `substreamedu-frontend/src/utils/englishMorphology.ts`
- `substreamedu-frontend/src/utils/wordSelection*.ts`
- `substreamedu-frontend/src/components/TextPasteHighlighter/useWordTranslation.ts`
- `substreamedu-frontend/src/components/TextPasteHighlighter/text.logic.ts`
- `substreamedu-frontend/src/components/TextPasteHighlighter/TextPasteHighlighter.test.tsx`
- `substreamedu-frontend/src/components/SongsPage/SongSearchPlayer.tsx`
- `substreamedu-frontend/src/components/SubtitleViewer/SubtitleViewer.tsx`
- `substreamedu-frontend/src/components/BooksPage/components/BookContent.tsx`
- `substreamedu-frontend/src/components/VideoPage/VideoPlayer.tsx`
- `substreamedu-frontend/src/components/VideoPage/hooks/useSubtitleTranslation*.ts`
- `substreamedu-frontend/src/components/VideoPage/utils/subtitleTranslationUtils*.ts`
- `substreamedu-frontend/src/components/VideoPage/room/room.logic*.ts`

## Acceptance Criteria

- Preserve the exact browser range and use the second sentence in “Their love was real. She loved him.” for the second “love”. Keep the sentence through save.
- Cover verbs with -ed, -ing and irregular forms, noun and phrase controls, and exact mode. Verify the translation and save payloads in Chrome across text, songs, books, subtitles and video.
- Run verify.sh and both local smoke suites.

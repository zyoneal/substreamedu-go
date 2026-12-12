# Spec 99: Flashcards 2-Card AI Sentence Pair Mode

- **Status**: Completed
- **Owner**: Engineering Agent
- **Created**: 2026-12-04

## Context & Problem Statement

On the `/learning` screen (`Flashcards.tsx`), learners currently review one FSRS card at a time via tap-to-reveal and left/right swipes. To practice active production and syntactic synthesis across vocabulary items, learners need a switchable mode on the same `/learning` screen that presents **2 distinct flashcards side by side** (showing both target words upfront with tap-to-reveal meaning/context hints) and a sentence input below where they compose a single sentence containing both words. An AI evaluator checks whether both words are used accurately and grammatically, explains errors, provides a corrected version when wrong, and integrates the outcome directly with FSRS scheduling (`good` on pass, rewrite or `again` / repeat later on error).

## Design It Twice (Architecture Options)

### Option A (Selected): Backward-Compatible Multi-Word Extension of `POST /practice/evaluate-sentence` + Dedicated `SentencePairWorkspace` Seam
- Extend `dto.EvaluateSentenceRequest` with optional `words: []EvaluateSentenceTargetWord` and `fluentLanguage` while keeping existing single-word `word`/`meaning` requests 100% backward-compatible.
- Extend `dto.EvaluateSentenceResponse` with optional `missing_words` and `word_checks` fields.
- Keep FSRS queue mutations centralized inside `useFlashcardsSession` via a single `handleBatchRating(cardIds, rating, responseTimeMs)` method; isolate pair selection and live target-word detection in pure `pairSessionUtils.ts`; render the 2-card UI in a self-contained `SentencePairWorkspace.tsx` component built strictly on canonical UI Kit primitives (`Card`, `Button`, `Textarea`, `Badge`, `SegmentedControl`).
- **Pros**: Zero duplicate HTTP routes, preserves existing `ActivePractice` single-word flow and all 14 existing `Flashcards.test.tsx` tests, crisp public seams for Go + React unit tests, zero DB schema changes.

### Option B (Rejected): New Dedicated `POST /practice/evaluate-pair-sentence` Endpoint & Separate `/learning/pairs` Route
- Would duplicate handler timeout/error handling, OpenAPI surface, and session filter/progress state across a second page route, forcing users to navigate away from `/learning` instead of toggling inline.

## Requirements & Architecture

### 1. Backend (`substreamedu-dictionary-service-go`)
- **Contract (`POST /api/dictionary/practice/evaluate-sentence`)**:
  - Backward compatible: accepts either `words: [{word, meaning, context}]` (1–5 items) or legacy `{word, meaning}`, plus required `sentence`, optional `learningLanguage`, optional `fluentLanguage`.
  - Returns `400 Bad Request` when `sentence` is empty/whitespace or no valid target words are supplied.
  - Returns `EvaluateSentenceResponse` with `is_correct`, `status` (`native | natural | minor_issues | incorrect`), `feedback`, `improved_version`, and optional `missing_words` + `word_checks`.
- **AI Prompt & Invariants (`internal/service/ai_service.go`)**:
  - Evaluates presence and semantic/grammatical accuracy of every target word (accepting valid morphological inflections like plurals/tenses).
  - Writes concise feedback in `fluentLanguage` (when provided) and always returns a natural corrected sentence in `learningLanguage` containing all target words in `improved_version` whenever corrections are needed.
  - Post-processes JSON safely (outermost `{...}` extraction) and enforces that if any target word is missing or marked unused/inaccurate, `is_correct` is forced to `false`.
  - Deterministic algorithmic fallback checks each target word with case-insensitive token/inflection matching so the endpoint never breaks when LLM providers time out or fail.
- **Database / Load Impact**: Zero migrations, zero extra DB queries; reuses existing 15s timeout and provider fallback chain.

### 2. Frontend (`substreamedu-frontend`)
- **Mode Switcher (`Flashcards.tsx`)**:
  - Add a Pixzen-styled `SegmentedControl` toggle on `/learning`: `Swipe cards` vs `2-Word Sentence` (persisted in `localStorage` under `srs_study_mode`, defaulting to `swipe` so existing workflows remain intact).
  - Disable `useFlashcardsKeyboard` while `sentence_pair` mode is active so typing in the `<Textarea>` never triggers card navigation/rating hotkeys.
- **Pair Selection & Batch FSRS Rating (`pairSessionUtils.ts`, `useFlashcardsSession.ts`)**:
  - `selectCardPair(reviewWords, currentIndex)` picks the current card and the next card with a distinct normalized `highlightedText` (avoiding pairing Recognition + Production cards of the same word), gracefully falling back to 1 card when only 1 distinct word remains.
  - `handleBatchRating(cardIds, rating, responseTimeMs)` updates `reviewWords`, `answeredIds`, `goodIds`, `sessionWords`, `ratingsCount`, checkpoint trigger, localStorage persistence, and dispatches `reviewCard2Button` per card (preserving `repeatInSession` re-queueing).
- **2-Card Composer UI (`SentencePairWorkspace.tsx`, `SentencePairWorkspace.module.css`)**:
  - Displays 2 target cards side-by-side (1 column on mobile `< 640px`), showing target word, IPA transcription, TTS pronunciation button, live inclusion badge, and tap-to-reveal meaning/definition/context/note hint.
  - Sentence `<Textarea>` below with `Check with AI` CTA (`Cmd/Ctrl + Enter` shortcut) and `Repeat later` action.
  - Evaluation feedback panel showing status badge, per-word check chips, feedback explanation, corrected sentence box ("How to say it correctly") with TTS audio + copy, and next-step buttons:
    - On `is_correct === true`: **Next pair** (rates cards `good`).
    - On `is_correct === false`: **Edit & re-check** (focuses textarea) and **Repeat later** (rates cards `again` and advances).
  - 100% Pixzen/Espresso semantic tokens (`var(--color-*)`), canonical UI Kit components, zero raw hex literals, zero UI emojis.

## Allowed files

- `context/feature_specs/99_flashcards_sentence_pair_mode.md`
- `context/progress_tracker.md`
- `context/api_specs/dictionary_service.yaml`
- `substreamedu-dictionary-service-go/internal/dto/dto.go`
- `substreamedu-dictionary-service-go/internal/handler/dictionary_ai_handler.go`
- `substreamedu-dictionary-service-go/internal/handler/dictionary_handler_test.go`
- `substreamedu-dictionary-service-go/internal/service/ai_service.go`
- `substreamedu-dictionary-service-go/internal/service/ai_sentence_eval_test.go`
- `substreamedu-frontend/src/services/DictionaryService.ts`
- `substreamedu-frontend/src/locales/en.json`
- `substreamedu-frontend/src/components/LearningPage/Flashcards.tsx`
- `substreamedu-frontend/src/components/LearningPage/Flashcards.test.tsx`
- `substreamedu-frontend/src/components/LearningPage/hooks/useFlashcardsSession.ts`
- `substreamedu-frontend/src/components/LearningPage/utils/pairSessionUtils.ts`
- `substreamedu-frontend/src/components/LearningPage/utils/pairSessionUtils.test.ts`
- `substreamedu-frontend/src/components/LearningPage/components/SentencePairWorkspace.tsx`
- `substreamedu-frontend/src/components/LearningPage/components/SentencePairWorkspace.module.css`
- `substreamedu-frontend/src/components/LearningPage/components/SentencePairWorkspace.test.tsx`

## Acceptance Criteria

1. `POST /api/dictionary/practice/evaluate-sentence` accepts multi-word `words[]` payloads and legacy single-word `word` payloads; rejects missing words/sentence with HTTP 400; detects missing words in fallback and enforces `is_correct = false` when any required word is unused or inaccurate.
2. On `/learning`, switching to `2-Word Sentence` shows 2 distinct word cards upfront with tap-to-reveal hints and a sentence input below; keyboard shortcuts from swipe mode do not interfere with typing.
3. Submitting a sentence invokes `DictionaryService.evaluateSentencePair(...)`, displays AI feedback and corrected sentence when errors exist, allows rewriting or clicking `Repeat later` (`again`), and advances with FSRS `good` rating when approved.
4. All Go tests (`go test -race ./...`), `golangci-lint`, frontend unit tests, TypeScript check, design-token guard (`check-design-tokens.sh`), and `./verify.sh` pass with zero errors.

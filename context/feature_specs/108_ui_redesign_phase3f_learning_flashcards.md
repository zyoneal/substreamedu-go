# Spec 108: UI Redesign Phase 3F — Learning & Flashcards (`Flashcards`, `ActivePractice`, `Flashcard`)

- **Status**: Completed
- **Author**: Antigravity (requested by user)
- **Date**: 2026-12-06
- **Design Contract**: [`DESIGN.md`](file:///Users/test/Desktop/substreamedu-go/DESIGN.md) ("Quiet Instrument" — Phase 3F of 4)

## Context & Problem Statement

`LearningPage` (`Flashcards`, `Flashcard`, `ActivePractice`, `SentencePairWorkspace`, `SessionFilterBar`) is the daily FSRS active-recall workspace and currently carries the second-largest remaining CSS debt in the app:
- **109 raw `#hex` literals** (`75` in `Flashcards.module.css`, `30` in `ActivePractice.module.css`, `4` in `ActivePractice.tsx`).
- **10 `translateY` hover lifts**, **14 pill shapes (`9999px`)**, **17 uppercase wide-tracked labels**, **4 infinite animations**, and **1 gradient**.
- Heavy shadows/pill buttons on FSRS rating controls, filter bar chips, and practice mode switches instead of a quiet, distraction-free recall surface.

## Goals & Non-Goals

### Goals
1. **Distraction-free practice & flashcard canvas** (`Flashcards.module.css`, `Flashcard.module.css`, `ActivePractice.module.css`, `SentencePairWorkspace.module.css`):
   - Flat true-neutral `1px` hairline surfaces (`--color-canvas`, `--color-surface`, `--color-surface-elevated`), generous whitespace, crisp `Geist` typography, and `tabular-nums` on card progress counters, streaks, and FSRS review intervals.
   - Replace `9999px` pill buttons and filter chips with crisp `8px` (`--rounded-md`) / `6px` (`--rounded-sm`) controls and quiet hover washes (`@media (hover: hover)`) + tactile `:active` (`scale(0.98)`, `100ms`), zero `translateY` hover lifts.
   - Preserve 3D card flip compositing and `prefers-reduced-motion: reduce` fallbacks.
2. **Consistent highlights, badges & motion** (`Flashcards.tsx`, `Flashcard.tsx`, `ActivePractice.tsx`, `SessionFilterBar.tsx`):
   - Apply `--color-word-highlight-bg` + `1px solid var(--color-word-highlight-border)` to target words highlighted inside example sentences and AI practice stories (matching `BookReader`, `Dictionary`, and `Videos`).
   - Use canonical `6px` dot `<Badge variant="srs-new" | "srs-learning" | "srs-mastered">` where FSRS status badges appear.
   - Use shared motion presets from `src/lib/motion.ts` (`<= 250ms` transitions, zero infinite decorative animations, zero bouncy/glare effects).
   - Remove the 4 raw `#hex` literals from `ActivePractice.tsx`.
3. **Complete Legacy Debt Sweep in LearningPage**:
   - **0** raw `#hex` literals across all `LearningPage/` CSS & TSX files (down from 109).
   - **0** decorative gradients, **0** `translateY` hover lifts, **0** pill shapes (`9999px` / `rounded-full` on buttons/chips), **0** `uppercase` labels, **0** infinite decorative animations, and normalized `z-index` tokens.
   - Zero changes to FSRS scheduling math, `useFlashcardsSession.ts`, `useFlashcardsKeyboard.ts`, `pairSessionUtils.ts`, or `storyHighlightUtils.ts`.

### Non-Goals
- Changing FSRS intervals, card rating API payloads, keyboard shortcut bindings, or story-generation prompts.
- Refactoring `HomePage`, `AdminDashboard`, `SongsPage`, `LoginPage`, or `TextPasteHighlighter` (tracked in remaining Phase 3G+ sweeps).

## Verification Plan

1. **Typecheck & Full Tests**:
   - `npx tsc --noEmit`
   - `CI=true npm test -- --watchAll=false` (including `Flashcards.test.tsx`, `Flashcard.test.tsx`, `ActivePractice.test.tsx`, `SentencePairWorkspace.test.tsx`, `pairSessionUtils.test.ts`, `storyHighlightUtils.test.ts`)
2. **Deterministic Guards & Debt Audit**:
   - `.harness/scripts/check-design-tokens.sh` (0 violations)
   - Static audit across `LearningPage/` confirming **0** raw `#hex`, **0** gradients, **0** `translateY(-` hover lifts, **0** `9999px` pills, **0** `uppercase`, and **0** infinite animations.
3. **Build & Lint**:
   - `npm run build`
   - `npx eslint` on all touched `LearningPage/` TS/TSX files.

## Allowed files

- `context/feature_specs/108_ui_redesign_phase3f_learning_flashcards.md`
- `substreamedu-frontend/src/components/LearningPage/Flashcards.tsx`
- `substreamedu-frontend/src/components/LearningPage/Flashcards.module.css`
- `substreamedu-frontend/src/components/LearningPage/Flashcard.tsx`
- `substreamedu-frontend/src/components/LearningPage/Flashcard.module.css`
- `substreamedu-frontend/src/components/LearningPage/ActivePractice.tsx`
- `substreamedu-frontend/src/components/LearningPage/ActivePractice.module.css`
- `substreamedu-frontend/src/components/LearningPage/components/SessionFilterBar.tsx`
- `substreamedu-frontend/src/components/LearningPage/components/SentencePairWorkspace.tsx`
- `substreamedu-frontend/src/components/LearningPage/components/SentencePairWorkspace.module.css`

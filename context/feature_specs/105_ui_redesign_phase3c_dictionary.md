# Spec 105: UI Redesign Phase 3C — Dictionary (`DictionaryPage` & `DictionaryItemsPage`)

- **Status**: Completed
- **Author**: Antigravity (requested by user)
- **Date**: 2026-12-06
- **Design Contract**: [`DESIGN.md`](file:///Users/test/Desktop/substreamedu-go/DESIGN.md) ("Quiet Instrument" — Phase 3C of 4)

## Context & Problem Statement

Dictionary (`DictionaryPage` + `DictionaryItemsPage`) is the core vocabulary workspace, currently carrying 2,639 lines of legacy CSS and substantial pre-redesign clutter:
- **173 hard-coded `#hex` literals** (`86` in `DictionaryPage.module.css`, `87` in `DictionaryItemsPage.module.css`).
- **24 pill shapes (`9999px`)**, **6 `translateY` hover lifts**, **5 infinite animations** + **2 legacy `Card` `animate-pulse` skeleton blocks**, **4 uppercase wide-tracked labels**, **7 decorative `box-shadow` declarations**, and **2 `backdrop-filter` blurs**.
- **Card-grid clutter**: collections (`DictionaryResourceCard`), word entries (`DictionaryWordCard`), and set terms (`DictionaryTermsList`) sit in heavy boxed cards instead of crisp open-canvas rows.
- **Filter & status noise**: view/category filters use pill chips; FSRS states (`srs-new`, `srs-learning`, `srs-mastered`) use loud colored badges rather than the canonical `6px` dot `Badge` primitive.

## Goals & Non-Goals

### Goals
1. **Refactor `DictionaryPage` (`DictionaryPage.tsx`, `DictionaryResourceCard.tsx`, `DictionaryWordCard.tsx`, `DictionaryPagination.tsx`, `DictionaryEditModal.tsx`, `DictionaryImportModal.tsx`, `DictionaryPage.module.css`)**:
   - **Header & stats**: Replace custom page header with canonical `<PageHeader>` (`title-1`, concise subtitle, right-aligned import/export/review `<Button>` actions). Keep vocabulary count telemetry (`Total Vocabulary Words`) as a clean inline open-canvas stat strip (`tabular-nums`, `1px` hairline, zero stat-card boxes).
   - **Filters & search**: Replace pill filter chips (`9999px`) with quiet **text tabs** (`2px` bottom `--color-ink` active underline, sentence case) paired with canonical `<Input>` search (`rounded-md`, `36px`).
   - **Open-canvas rows**:
     - Collections (`DictionaryResourceCard`) and vocabulary entries (`DictionaryWordCard`) render on open-canvas rows (`RowList` / `Row` or flat hairline-separated rows matching `Row` anatomy: `1px` bottom hairline, subtle hover wash, zero outer card box/shadow, zero `translateY` lift, right-aligned `tabular-nums` word count / interval metadata, inline audio/edit/delete icon buttons).
     - FSRS state badges use canonical `<Badge variant="srs-new" | "srs-learning" | "srs-mastered">` (compact `6px` radius, sentence case, quiet `6px` semantic dot).
   - **Loading & empty states**: Replace the 2 legacy `<Card className="... animate-pulse rounded-2xl">` placeholders with canonical `<Skeleton>` rows, and use canonical `<EmptyState>` (preserving empty-state copy and `Explore Videos` link asserted in `DictionaryPage.test.tsx`).
   - **Modals & pagination**: Tokenize `DictionaryEditModal`, `DictionaryImportModal`, and `DictionaryPagination` (`rounded-md` buttons, canonical `<Input>`/`<Textarea>`, `tabular-nums` page counters, zero raw hex).
2. **Refactor `DictionaryItemsPage` (`DictionaryItemsPage.tsx`, `DictionaryTermsList.tsx`, `ParallaxFlashcardTicket.tsx`, `BinButton.tsx`, `DictionaryItemsPage.module.css`)**:
   - **Header**: Use canonical `<PageHeader>` (or quiet top back-link + `title-1` + Anki export / shuffle / review `<Button>` actions).
   - **Terms list (`DictionaryTermsList.tsx`)**: Render terms in a clean open-canvas hairline list (`RowList` anatomy: word + IPA in `font-mono`, definition/translation, context snippet with `--color-word-highlight-*` accent on the target word, right-aligned TTS + delete controls, zero nested boxes).
   - **Flashcard stage (`ParallaxFlashcardTicket.tsx`)**: Strip heavy gradients, shadows, and decorative infinite motion; keep crisp `1px` hairline card surface (`rounded-lg`, `--color-surface`), `tabular-nums` counter (`No. 0001 · 2`), and tactile flip transition (`<= 250ms`). Preserve `aria-pressed` and click/keyboard flip behavior.
3. **Complete Legacy Debt Sweep in Dictionary**:
   - **0** raw `#hex` literals across `DictionaryPage.module.css` and `DictionaryItemsPage.module.css` (sweeping all **173** literals).
   - **0** `translateY(-...)` hover lifts, **0** infinite decorative animations / `animate-pulse` on `<Card>`, **0** pill shapes (`9999px` / `rounded-full` on buttons/chips/cards), **0** `backdrop-filter` blurs, **0** `uppercase` labels, and normalized `z-index` tokens.
   - Update `DictionaryItemsPage.test.tsx` CSS assertions from legacy `#f5f3ef` checks to canonical token assertions while keeping all behavioral tests passing.

### Non-Goals
- Changing any API calls, pagination cursors, import parsers (`importParser.ts`), FSRS status calculation (`srsStatusUtils.ts`), or TTS hooks (`useTTS.ts`).
- Refactoring Videos, Dashboard, Learning/Flashcards, or Home pages.

## Verification Plan

1. **Typecheck & Full Tests**:
   - `npx tsc --noEmit`
   - `CI=true npm test -- --watchAll=false` (including `DictionaryPage.test.tsx`, `DictionaryWordCard.test.tsx`, `DictionaryItemsPage.test.tsx`, `dictionaryUtils.test.ts`, `importParser.test.ts`)
2. **Deterministic Guards & Debt Audit**:
   - `.harness/scripts/check-design-tokens.sh` (0 violations)
   - Static audit confirming **0** raw `#hex`, **0** `translateY(-` lifts, **0** `infinite` / `animate-pulse`, **0** `9999px` pills, **0** `backdrop-filter`, and **0** `uppercase` across all touched Dictionary CSS/TSX files.
3. **Build & Lint**:
   - `npm run build`
   - `npx eslint` on all touched Dictionary TS/TSX files.

## Allowed files

- `context/feature_specs/105_ui_redesign_phase3c_dictionary.md`
- `substreamedu-frontend/src/components/DictionaryPage/DictionaryPage.tsx`
- `substreamedu-frontend/src/components/DictionaryPage/DictionaryPage.module.css`
- `substreamedu-frontend/src/components/DictionaryPage/DictionaryPage.test.tsx`
- `substreamedu-frontend/src/components/DictionaryPage/components/DictionaryResourceCard.tsx`
- `substreamedu-frontend/src/components/DictionaryPage/components/DictionaryWordCard.tsx`
- `substreamedu-frontend/src/components/DictionaryPage/components/DictionaryWordCard.test.tsx`
- `substreamedu-frontend/src/components/DictionaryPage/components/DictionaryPagination.tsx`
- `substreamedu-frontend/src/components/DictionaryPage/components/DictionaryEditModal.tsx`
- `substreamedu-frontend/src/components/DictionaryPage/components/DictionaryImportModal.tsx`
- `substreamedu-frontend/src/components/DictionaryItemsPage/DictionaryItemsPage.tsx`
- `substreamedu-frontend/src/components/DictionaryItemsPage/DictionaryItemsPage.test.tsx`
- `substreamedu-frontend/src/components/DictionaryItemsPage/DictionaryTermsList.tsx`
- `substreamedu-frontend/src/components/DictionaryItemsPage/ParallaxFlashcardTicket.tsx`
- `substreamedu-frontend/src/components/DictionaryItemsPage/BinButton.tsx`
- `substreamedu-frontend/src/components/DictionaryItemsPage/css/DictionaryItemsPage.module.css`

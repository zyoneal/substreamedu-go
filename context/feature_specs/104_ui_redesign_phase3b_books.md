# Spec 104: UI Redesign Phase 3B — Books (`BooksCatalog` & `BookReader`)

- **Status**: Completed
- **Author**: Antigravity (requested by user)
- **Date**: 2026-12-06
- **Design Contract**: [`DESIGN.md`](file:///Users/test/Desktop/substreamedu-go/DESIGN.md) ("Quiet Instrument" — Phase 3B of 4)

## Context & Problem Statement

Books is one of SubStreamEdu's flagship reading surfaces, yet its CSS and layout carry heavy pre-redesign clutter:
- **150 hard-coded `#hex` literals** (`96` in `BooksCatalog.module.css`, `52` in `BookReader.module.css`, `1` each in `BookFolioCard.tsx` and `BookContinueDesk.tsx`).
- **22 pill shapes (`9999px`)**, **12 uppercase wide-tracked labels**, **19 `box-shadow` declarations**, **5 `translateY` hover lifts**, and **4 `backdrop-filter` blurs**.
- **`BooksCatalog` clutter**: redundant stat chips (`10 Editions`, `A1–C1 CEFR Graded`) beside the page title, uppercase `GRADED EXTENSIVE READING` pill eyebrow, `BookContinueDesk` nesting a bordered quote preview box inside a filled bento card, pill-shaped CEFR filter chips, and framed book cards with 4+ metadata pills per item.
- **`BookReader` clutter**: hard-coded warm paper / espresso hex colors, dashed black word highlights (`rgba(10,10,10,0.06)` + invert-to-black hover) instead of the approved `--color-word-highlight-*` tokens, and heavy chrome around the reading canvas.

## Goals & Non-Goals

### Goals
1. **Refactor `BooksCatalogPage` (`BooksCatalogPage.tsx`, `BookContinueDesk.tsx`, `BookFolioCard.tsx`, `BooksCatalog.module.css`)**:
   - **Header**: Replace custom header + stat chips + `GRADED EXTENSIVE READING` pill eyebrow with canonical `<PageHeader>` (`title-1` + concise subtitle + right-aligned `Upload book` `<Button variant="secondary">` action; zero stat chips, zero bottom hairline).
   - **Featured / Continue Desk (`BookContinueDesk.tsx`)**: Flatten nested boxes — remove the inner bordered excerpt card so the cover, resume/recommended metadata, excerpt preview, and single primary CTA (`<Button variant="accent">` / `<Button variant="primary">`) sit cleanly on one flat hairline-bordered or surface-elevated strip without cards-inside-cards. Preserve `data-testid="book-continue-desk"` and all copy/progress hooks.
   - **Filter bar**: Replace pill filter chips (`9999px`) with quiet **text tabs** (`<button type="button">` with a `2px` bottom `--color-ink` active indicator per `DESIGN.md §6`, sentence case, zero pills) paired with the canonical `<Input>` search field (`rounded-md`, `36px`).
   - **Book catalog grid (`BookFolioCard.tsx`)**: Remove outer card fills, heavy shadows, `translateY` hover lifts, and multi-pill metadata clutter. Render flat, airy open-canvas items (crisp cover with `rounded-lg`, title `title-3`, author `caption`, single consolidated metadata line like `A1 · 8 min · 1,450 words` with `tabular-nums`, and a quiet hairline/hover state). Keep `1px` hairline separation without nested boxes; zero legacy `Card` aliases (`bento`/`elevated`/`dashed`).
   - **Empty / error states**: Use `<EmptyState>` and quiet inline error banner.
2. **Refactor `BookReader` (`BookReaderPage.tsx`, `BookReaderHeader.tsx`, `BookContent.tsx`, `ChapterDrawer.tsx`, `BookReader.module.css`)**:
   - **Distraction-free reading canvas**: Enforce comfortable `60–68ch` measure (`var(--container-reading)`), `19px` / `1.7` line-height (`type-reading`), generous whitespace, and quiet top/bottom reader controls (`BookReaderHeader`, `ChapterDrawer` with solid scrim `rgba(0,0,0,0.4)` and `var(--z-overlay)` / `var(--z-modal)`).
   - **Saved word highlights (functional exception per `DESIGN.md §2.1`)**: Replace hard-coded `#0a0a0a` / `#f5f3ef` dashed highlights and full-invert hover with `--color-word-highlight-bg`, `1px solid var(--color-word-highlight-border)` bottom border, and `--color-word-highlight-hover-bg` on hover — zero layout shift, zero bouncy hover, immediately scannable across light and dark reading themes. Keep subtle FSRS tier differentiation using semantic tokens (`--color-word-highlight-*`, `--color-success`, `--color-accent`).
   - **Interactive states & focus**: Clean `:hover` (`@media (hover: hover)`), `:focus-visible` (`2px solid var(--color-focus-ring)`), `:active` (`scale(0.98)`), and `44px` mobile touch targets.
3. **Complete Legacy Debt Sweep in Books**:
   - **0** raw `#hex` literals across `BooksCatalog.module.css`, `BookReader.module.css`, `BookFolioCard.tsx`, `BookContinueDesk.tsx`, and all other touched Books files (sweeping all **150** literals).
   - **0** `translateY(-...)` hover lifts, **0** infinite decorative animations, **0** `backdrop-filter` blurs, **0** ad-hoc numeric `z-index` values, and **0** `uppercase` labels on buttons/tabs/eyebrows.
   - Preserve all existing EPUB/TXT parsing, IndexedDB `BookStorage`, pagination, word selection/translation popover, audio/TTS, and reading progress logic.

### Non-Goals
- Refactoring `TranslationPopover.tsx` (shared across Videos & Books; handled in its own Phase 3B sweep).
- Refactoring Videos, Dictionary, Dashboard, Learning, or Home pages.
- Changing any curated book content (`curatedBooks.ts`) or storage/parser services (`bookStorage.ts`, `epubParser.ts`, `txtParser.ts`, `paginateBook.ts`).

## Verification Plan

1. **Typecheck & Full Tests**:
   - `npx tsc --noEmit`
   - `CI=true npm test -- --watchAll=false` (including `BooksCatalogPage.test.tsx`, `BookReaderPage.test.tsx`, `bookStorage.test.ts`, `epubParser.test.ts`, `txtParser.test.ts`, `paginateBook.test.ts`)
2. **Deterministic Guards & Debt Audit**:
   - `.harness/scripts/check-design-tokens.sh` (0 violations)
   - Verify `0` raw `#hex`, `0` `translateY(-`, `0` `infinite`, `0` `backdrop-filter` across all touched `BooksPage/` files.
3. **Build & Lint**:
   - `npm run build`
   - `npx eslint` on all touched BooksPage TS/TSX files.

## Allowed files

- `context/feature_specs/104_ui_redesign_phase3b_books.md`
- `substreamedu-frontend/src/components/BooksPage/BooksCatalogPage.tsx`
- `substreamedu-frontend/src/components/BooksPage/BooksCatalogPage.test.tsx`
- `substreamedu-frontend/src/components/BooksPage/BookReaderPage.tsx`
- `substreamedu-frontend/src/components/BooksPage/BookReaderPage.test.tsx`
- `substreamedu-frontend/src/components/BooksPage/components/BookContinueDesk.tsx`
- `substreamedu-frontend/src/components/BooksPage/components/BookFolioCard.tsx`
- `substreamedu-frontend/src/components/BooksPage/components/BookReaderHeader.tsx`
- `substreamedu-frontend/src/components/BooksPage/components/BookContent.tsx`
- `substreamedu-frontend/src/components/BooksPage/components/ChapterDrawer.tsx`
- `substreamedu-frontend/src/components/BooksPage/css/BooksCatalog.module.css`
- `substreamedu-frontend/src/components/BooksPage/css/BookReader.module.css`

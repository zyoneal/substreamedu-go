# Spec 110: UI Redesign Phase 3H — Final Long-Tail Debt Sweep (0 Violations Across Frontend)

- **Status**: Completed
- **Author**: Antigravity (requested by user)
- **Date**: 2026-12-06
- **Design Contract**: [`DESIGN.md`](file:///Users/test/Desktop/substreamedu-go/DESIGN.md) ("Quiet Instrument" — Phase 3H of 4)

## Context & Problem Statement

All primary user-facing surfaces (`Header`, `Books`, `Dictionary`, `Dashboard`, `Videos`, `Learning / Flashcards`, `HomePage`) are now at **0 violations**. Remaining legacy CSS debt across secondary pages and shared/UI widgets totals:
- **~597 raw `#hex` literals** across **35 CSS modules**.
- **4 decorative gradients**, **18 `translateY` hover lifts**, **49 `9999px` pill shapes**, **19 `backdrop-filter` blurs**, **49 `uppercase` labels**, and **15 infinite animations**.

Clearing this final long-tail debt in two verified batches brings the entire `substreamedu-frontend/src/components/` tree to **0 raw `#hex` literals** and full `DESIGN.md` compliance before Phase 4 visual polish.

## Execution Batches

### Batch 1 — Secondary User-Facing Pages (12 CSS modules)
- `LoginPage`: `Login.module.css`, `LoginPage.module.css` (`66` hex, `2` gradients, `1` lift, `7` uppercase, `2` infinite)
- `Subscribe` & `PremiumLimitModal`: `Subscribe/styles/layout.module.css`, `PremiumLimitModal.module.css` (`64` hex, `4` lifts, `6` pills, `5` uppercase)
- `SongsPage`: `SongSearchBar.module.css`, `SongSearchPlayer.module.css`, `SongSearchResults.module.css` (`94` hex, `3` lifts, `6` pills, `4` uppercase, `1` infinite)
- `SubtitlesPage` & `SubtitleViewer`: `SubtitlesPage.module.css`, `SubtitleViewer.module.css` (`78` hex, `2` lifts, `9` pills, `8` uppercase, `3` infinite) — also upgrades `.highlightedText` in `SubtitleViewer.module.css` and `SongSearchPlayer.module.css` to canonical `--color-word-highlight-*` tokens
- `TextPasteHighlighter`: `TextPasteHighlighter.module.css` (`54` hex, `1` lift, `8` pills, `2` blurs, `7` uppercase, `1` infinite)
- `TelegramBotPage` & `TiktokPage`: `TelegramBotPage.module.css`, `TiktokPage.module.css` (`28` hex, `2` lifts, `2` pills, `2` blurs, `3` uppercase)
- **Batch 1 Gate**: `npx tsc --noEmit`, targeted + full tests, `.harness/scripts/check-design-tokens.sh`, and zero-violation audit on all 12 Batch 1 files.

### Batch 2 — Admin & Shared / Secondary UI Widgets (23 CSS modules)
- `AdminDashboard`: `AdminDashboard.module.css`, `UserTable.module.css` (`103` hex, `3` pills, `2` blurs, `5` uppercase)
- `shared`: `MobileHint.module.css`, `SearchableSelect.module.css` (`21` hex, `2` lifts, `3` pills, `8` blurs, `2` uppercase)
- `LanguageSelector` & `LoadingPage`: `LanguageSelector.module.css`, `LoadingPage.module.css` (`19` hex, `1` lift, `1` uppercase, `2` infinite)
- Secondary `ui` widgets (17 CSS modules): `CopyButton.module.css`, `DynamicText.module.css`, `EmptyState.module.css`, `ExpandCard.module.css`, `FileDropZone.module.css`, `FocusModeToggle.module.css`, `LoadingToSuccessButton.module.css`, `PageFlip.module.css`, `PaginationDots.module.css`, `ReadAlongText.module.css`, `SegmentedControl.module.css`, `Skeleton.module.css`, `StepProgress.module.css`, `StorageMeter.module.css`, `StreamingText.module.css`, `SwipeDeck.module.css`, `ToggleSwitch.module.css` (`70` hex, `2` gradients, `1` lift, `12` pills, `3` uppercase, `3` infinite)
- **Batch 2 Gate**: Full verification (`npx tsc --noEmit`, full 94-suite test run, `npm run build`, `.harness/scripts/check-design-tokens.sh`, and global zero-debt audit across the entire `src/components/` tree).

## Goals & Non-Goals

### Goals
- **0** raw `#hex` literals across all 35 CSS modules (bringing global `src/components/` CSS hex count to **0**).
- **0** decorative gradients, **0** `translateY` hover lifts, **0** `9999px` pill shapes, **0** `backdrop-filter` blurs (outside sticky `Header.module.css`), **0** `uppercase` labels, **0** infinite animations, and normalized `--z-*` z-index tokens.
- Apply `--color-word-highlight-bg` + `1px solid var(--color-word-highlight-border)` to saved-word highlights in `SubtitleViewer` and `SongSearchPlayer` for 100% app-wide consistency.

### Non-Goals
- Zero edits to TSX business logic, auth flows, Google OAuth, Stripe/payment hooks, or admin API calls.

## Allowed files

- `context/feature_specs/110_ui_redesign_phase3h_long_tail_sweep.md`
- `substreamedu-frontend/src/components/LoginPage/css/Login.module.css`
- `substreamedu-frontend/src/components/LoginPage/css/LoginPage.module.css`
- `substreamedu-frontend/src/components/Subscribe/styles/layout.module.css`
- `substreamedu-frontend/src/components/PremiumLimitModal.module.css`
- `substreamedu-frontend/src/components/SongsPage/SongSearchBar.module.css`
- `substreamedu-frontend/src/components/SongsPage/SongSearchPlayer.module.css`
- `substreamedu-frontend/src/components/SongsPage/SongSearchResults.module.css`
- `substreamedu-frontend/src/components/SubtitlesPage/css/SubtitlesPage.module.css`
- `substreamedu-frontend/src/components/SubtitleViewer/css/SubtitleViewer.module.css`
- `substreamedu-frontend/src/components/TextPasteHighlighter/TextPasteHighlighter.module.css`
- `substreamedu-frontend/src/components/TelegramBotPage/css/TelegramBotPage.module.css`
- `substreamedu-frontend/src/components/TiktokPage/css/TiktokPage.module.css`
- `substreamedu-frontend/src/components/AdminDashboard/css/AdminDashboard.module.css`
- `substreamedu-frontend/src/components/AdminDashboard/css/UserTable.module.css`
- `substreamedu-frontend/src/components/shared/MobileHint.module.css`
- `substreamedu-frontend/src/components/shared/SearchableSelect.module.css`
- `substreamedu-frontend/src/components/LanguageSelector/LanguageSelector.module.css`
- `substreamedu-frontend/src/components/LoadingPage/css/LoadingPage.module.css`
- `substreamedu-frontend/src/components/ui/CopyButton.module.css`
- `substreamedu-frontend/src/components/ui/DynamicText.module.css`
- `substreamedu-frontend/src/components/ui/EmptyState.module.css`
- `substreamedu-frontend/src/components/ui/ExpandCard.module.css`
- `substreamedu-frontend/src/components/ui/FileDropZone.module.css`
- `substreamedu-frontend/src/components/ui/FocusModeToggle.module.css`
- `substreamedu-frontend/src/components/ui/LoadingToSuccessButton.module.css`
- `substreamedu-frontend/src/components/ui/PageFlip.module.css`
- `substreamedu-frontend/src/components/ui/PaginationDots.module.css`
- `substreamedu-frontend/src/components/ui/ReadAlongText.module.css`
- `substreamedu-frontend/src/components/ui/SegmentedControl.module.css`
- `substreamedu-frontend/src/components/ui/Skeleton.module.css`
- `substreamedu-frontend/src/components/ui/StepProgress.module.css`
- `substreamedu-frontend/src/components/ui/StorageMeter.module.css`
- `substreamedu-frontend/src/components/ui/StreamingText.module.css`
- `substreamedu-frontend/src/components/ui/SwipeDeck.module.css`
- `substreamedu-frontend/src/components/ui/ToggleSwitch.module.css`

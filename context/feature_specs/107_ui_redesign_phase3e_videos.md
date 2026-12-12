# Spec 107: UI Redesign Phase 3E — Videos (`VideoPage` Catalog, URL Input, Player & Modals)

- **Status**: Completed
- **Author**: Antigravity (requested by user)
- **Date**: 2026-12-06
- **Design Contract**: [`DESIGN.md`](file:///Users/test/Desktop/substreamedu-go/DESIGN.md) ("Quiet Instrument" — Phase 3E of 4)

## Context & Problem Statement

`VideoPage` is the largest legacy CSS surface in `substreamedu-frontend/`: **10,316 lines** across **14 CSS modules** containing:
- **733 hard-coded `#hex` literals** (`330` in `VideoPlayerPopover.module.css`, `289` across the 6 player modals, `97` across catalog/input/upload modules, `17` in `OnboardingGuideBar.module.css`).
- **47 `translateY` hover lifts**, **56 pill shapes (`9999px`)**, **52 uppercase wide-tracked labels**, **96 `box-shadow` declarations**, **31 `backdrop-filter` blurs**, **18 infinite animations**, and **6 decorative gradients**.
- **Catalog clutter**: YouTube URL input wrapped inside a filled bento card with a brand-red YouTube icon and unreadable gray disabled pill button (`WATCH`), pill mode-switch tabs (`YOUTUBE | OPEN VIDEO | GOOGLE DRIVE`), framed video cards with shadows/lifts, and colored channel avatar circles.
- **Player & modal clutter**: Heavy blurred modal scrims (`backdrop-filter`), ad-hoc numeric `z-index` values, and inconsistent saved-word highlight styles across subtitles and modals.

## Goals & Non-Goals

### Goals
1. **Workstream A — Video Catalog, URL Input & Upload** (`VideoPage.tsx`, `VideoPage.module.css`, `YouTubeUrlInput.tsx`, `YouTubeUrlInput.module.css`, `QuickStartVideoPicks.module.css`, `RecommendedChannels.module.css`, `VideoUpload.module.css`, `GoogleDriveButton.module.css`):
   - **Header & mode tabs**: Use canonical `<PageHeader>` (`title-1` + right-aligned quiet text tabs / segmented source switch for YouTube / Open video / Google Drive — zero `9999px` uppercase pills).
   - **URL input (`YouTubeUrlInput`)**: Remove the nested filled outer card; use canonical `<Input>` (`rounded-md`, neutral mute icon instead of red YouTube icon) + `<Button variant="accent">` (readable disabled state at `opacity: 0.4`, sentence case `Watch`).
   - **Quick-start picks & channels**: Unframed thumbnails (`rounded-lg` image + title/description below, compact `6px` CEFR `<Badge>` + `tabular-nums` duration, zero card box fill/shadow/lift); flat hairline channel rows/chips.
   - **Upload & Google Drive**: Clean `1px` hairline surfaces, `rounded-md` buttons, zero raw `#hex`.
2. **Workstream B — Player, Subtitles & Onboarding** (`VideoPlayerPopover.module.css`, `OnboardingGuideBar.module.css`):
   - **Distraction-free cinema surface**: Keep dark cinema surface (`--color-canvas`, `--color-surface-elevated`) quiet and low-chrome; preserve all player layout, Plyr/YouTube sizing, and subtitle cue positioning.
   - **Consistent saved-word highlights**: Apply `--color-word-highlight-bg`, `1px solid var(--color-word-highlight-border)`, and `--color-word-highlight-hover-bg` to saved vocabulary highlights in subtitles so Videos matches `BookReader` and `Dictionary`.
   - **Tokenize & trim**: Replace all **347** raw `#hex` literals, remove `translateY` hover lifts, pill buttons, decorative gradients, infinite animations, and `backdrop-filter` blurs, and normalize `z-index` to `--z-*` tokens.
3. **Workstream C — Player Modals & Overlays** (`FilmSelectionModal.module.css`, `SubtitleSearchModal.module.css`, `LessonStudioModal.module.css`, `GrammarSpotlightModal.module.css`, `VideoGrammarIndexModal.module.css`, `ReelGeneratorModal.module.css`):
   - Replace all blurred modal scrims (`backdrop-filter`) with solid `rgba(0, 0, 0, 0.4)` and normalize `z-index` to `var(--z-overlay)` / `var(--z-modal)` / `var(--z-popover)`.
   - Sweep all **289** raw `#hex` literals, decorative gradients, `translateY` hover lifts, pill shapes, uppercase labels, and infinite animations across all 6 modal CSS modules.
4. **Zero Business-Logic Risk**:
   - Do **not** alter video playback, Plyr/YouTube iframe hooks, subtitle parsing/sync, URL parsing, Google Drive OAuth/picker, or lesson/reel generation logic.

### Non-Goals
- Refactoring `TranslationPopover.tsx` (shared across Videos & Books; handled separately).
- Refactoring Learning/Flashcards, Home, or Admin pages.

## Verification Plan

1. **Typecheck & Full Tests**:
   - `npx tsc --noEmit`
   - `CI=true npm test -- --watchAll=false` (all 94 suites including `VideoPage.test.tsx`, `VideoPlayerHeader.test.tsx`, `useVideoOnboarding.test.ts`, `subtitlePlaybackModes.test.ts`, `subtitleTranslationUtils.test.ts`)
2. **Deterministic Guards & Debt Audit**:
   - `.harness/scripts/check-design-tokens.sh` (0 violations)
   - Static audit across all 14 `VideoPage/` CSS modules confirming **0** raw `#hex` literals (down from 733), **0** decorative gradients, **0** `translateY(-` hover lifts, **0** `9999px` pill shapes, **0** `backdrop-filter` blurs, **0** `uppercase` labels, and **0** infinite decorative animations.
3. **Build & Lint**:
   - `npm run build`
   - `npx eslint` on any modified `VideoPage/` TS/TSX files.

## Allowed files

- `context/feature_specs/107_ui_redesign_phase3e_videos.md`
- `substreamedu-frontend/src/components/VideoPage/VideoPage.tsx`
- `substreamedu-frontend/src/components/VideoPage/css/VideoPage.module.css`
- `substreamedu-frontend/src/components/VideoPage/css/VideoPlayerPopover.module.css`
- `substreamedu-frontend/src/components/VideoPage/components/YouTubeUrlInput.tsx`
- `substreamedu-frontend/src/components/VideoPage/components/YouTubeUrlInput.module.css`
- `substreamedu-frontend/src/components/VideoPage/components/QuickStartVideoPicks.module.css`
- `substreamedu-frontend/src/components/VideoPage/components/RecommendedChannels.module.css`
- `substreamedu-frontend/src/components/VideoPage/components/VideoUpload.module.css`
- `substreamedu-frontend/src/components/VideoPage/components/GoogleDriveButton.module.css`
- `substreamedu-frontend/src/components/VideoPage/components/OnboardingGuideBar.module.css`
- `substreamedu-frontend/src/components/VideoPage/components/FilmSelectionModal.module.css`
- `substreamedu-frontend/src/components/VideoPage/components/SubtitleSearchModal.module.css`
- `substreamedu-frontend/src/components/VideoPage/components/LessonStudioModal.module.css`
- `substreamedu-frontend/src/components/VideoPage/components/GrammarSpotlightModal.module.css`
- `substreamedu-frontend/src/components/VideoPage/components/VideoGrammarIndexModal.module.css`
- `substreamedu-frontend/src/components/VideoPage/components/ReelGeneratorModal.module.css`

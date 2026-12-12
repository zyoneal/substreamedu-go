# Spec 106: UI Redesign Phase 3D — Dashboard (`DashboardPage` & `StreakShareModal`)

- **Status**: Completed
- **Author**: Antigravity (requested by user)
- **Date**: 2026-12-06
- **Design Contract**: [`DESIGN.md`](file:///Users/test/Desktop/substreamedu-go/DESIGN.md) ("Quiet Instrument" — Phase 3D of 4)

## Context & Problem Statement

Dashboard (`DashboardPage` + `StreakShareModal`) is the authenticated landing workspace and currently carries the highest gradient density in the app:
- **140 hard-coded `#hex` literals in CSS** (`74` in `DashboardPage.module.css`, `66` in `StreakShareModal.module.css`) plus **44 raw `#hex` literals in `StreakShareModal.tsx`** (neon flame SVGs and purple/orange/cyan canvas poster gradients).
- **17 decorative gradients**, **26 `box-shadow` declarations**, **12 uppercase wide-tracked labels**, **10 pill shapes (`9999px`)**, **5 `translateY` hover lifts**, **5 `backdrop-filter` blurs**, and **4 infinite animations**.
- **Nested & heavy bento boxes**: telemetry stats, SRS review card, vault stats, and the 6 learning format studios sit in shadowed bento cards with hover lifts and pill tags.
- **`StreakShareModal`**: uses a blurred scrim, ad-hoc `z-index`, neon/gradient share card previews, and legacy `e-Ukraine` / `JetBrains Mono` canvas fonts.

## Goals & Non-Goals

### Goals
1. **Refactor `DashboardPage` (`DashboardPage.tsx`, `DashboardTelemetryCards.tsx`, `DashboardFormatCards.tsx`, `WelcomeModal.tsx`, `DashboardPage.module.css`)**:
   - **Flat true-neutral telemetry & stats**: Replace heavy bento stat cards and shadows with a crisp open-canvas hairline telemetry strip (`1px solid var(--color-hairline)`, `tabular-nums`, zero nested boxes, zero glowing shadows, zero `translateY` hover lifts). Preserve all live telemetry values (`totalWords`, `sessionCards`, `dueToday`, `newWords`, `streakDays`, `weekDays`, `StorageMeter`).
   - **Learning formats & recent activity (`DashboardFormatCards.tsx`)**: Flatten the 6 learning studios (`Video-based learning`, `Learning with songs`, `Learning with books`, `Learning with texts`, `Learning with subtitles`, `Telegram bot practice`) into crisp, airy open-canvas rows / flat `1px` hairline items (subtle hover wash, `rounded-md` / `rounded-lg`, zero shadows, zero hover lifts, zero pill tags). Preserve hero recent-video deep link (`/videos?videoUrl=...`).
   - **Header & spacing**: Strict 4/8px spacing grid (`var(--container-wide)` `1200px`), generous negative space between sections, sentence-case headings and labels (zero `text-transform: uppercase`).
2. **Refactor `StreakShareModal` (`StreakShareModal.tsx`, `StreakShareModal.module.css`)**:
   - **Zero decorative gradients & zero blur scrims**: Replace all 17 CSS gradients and blurred backdrop with a solid `rgba(0, 0, 0, 0.4)` scrim (`var(--z-overlay)` / `var(--z-modal)`), flat monochrome-first share card preview (`1px solid var(--color-hairline)`, `rounded-lg`, `tabular-nums`, muted ochre accent only where functional).
   - **Quiet monochrome `VectorFlameIcon` & Canvas PNG export**: Replace multi-stop neon/purple/cyan SVG gradients in `VectorFlameIcon` with clean `currentColor` / `var(--color-accent)` vector paths, and drive the PNG `<canvas>` export from live CSS custom properties (`getComputedStyle(document.documentElement)`) with `Geist` / `Geist Mono` typography — zero raw `#hex` literals in `StreakShareModal.tsx`.
3. **Complete Legacy Debt Sweep in Dashboard**:
   - **0** decorative gradients (`linear-gradient` / `radial-gradient` / `conic-gradient`) across `DashboardPage.module.css` and `StreakShareModal.module.css` (down from **17**).
   - **0** raw `#hex` literals across `DashboardPage.module.css`, `StreakShareModal.module.css`, and `StreakShareModal.tsx` (down from **184** total).
   - **0** `translateY(-...)` hover lifts, **0** infinite decorative animations, **0** `9999px` pill buttons/chips, **0** `backdrop-filter` blurs, **0** `uppercase` labels, and normalized `z-index` tokens.
   - Keep `.pixzenGrain` DOM marker and all `DashboardPage.test.tsx` assertions green.

### Non-Goals
- Changing `useDashboardData.ts`, `dashboardUtils.ts`, `DictionaryService`, or `useRecentVideos` hooks.
- Refactoring Videos, Learning/Flashcards, Home, or Admin pages.

## Verification Plan

1. **Typecheck & Full Tests**:
   - `npx tsc --noEmit`
   - `CI=true npm test -- --watchAll=false` (including `DashboardPage.test.tsx`)
2. **Deterministic Guards & Debt Audit**:
   - `.harness/scripts/check-design-tokens.sh` (0 violations)
   - Static audit confirming **0** raw `#hex`, **0** gradients, **0** `translateY(-` lifts, **0** `infinite` animations, **0** `9999px` pills, **0** `backdrop-filter`, and **0** `uppercase` across all touched Dashboard modules.
3. **Build & Lint**:
   - `npm run build`
   - `npx eslint` on all touched Dashboard TS/TSX files.

## Allowed files

- `context/feature_specs/106_ui_redesign_phase3d_dashboard.md`
- `substreamedu-frontend/src/components/DashboardPage/DashboardPage.tsx`
- `substreamedu-frontend/src/components/DashboardPage/DashboardPage.test.tsx`
- `substreamedu-frontend/src/components/DashboardPage/components/DashboardTelemetryCards.tsx`
- `substreamedu-frontend/src/components/DashboardPage/components/DashboardFormatCards.tsx`
- `substreamedu-frontend/src/components/DashboardPage/components/WelcomeModal.tsx`
- `substreamedu-frontend/src/components/DashboardPage/components/StreakShareModal.tsx`
- `substreamedu-frontend/src/components/DashboardPage/components/StreakShareModal.module.css`
- `substreamedu-frontend/src/components/DashboardPage/css/DashboardPage.module.css`

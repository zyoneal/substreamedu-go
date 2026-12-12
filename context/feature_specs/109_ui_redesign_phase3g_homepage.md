# Spec 109: UI Redesign Phase 3G — HomePage (`HomePage`, `HeroCinemaPlayer`, `ScrollingTextWall`, `pixzen.module.css`)

- **Status**: Completed
- **Author**: Antigravity (requested by user)
- **Date**: 2026-12-06
- **Design Contract**: [`DESIGN.md`](file:///Users/test/Desktop/substreamedu-go/DESIGN.md) ("Quiet Instrument" — Phase 3G of 4)

## Context & Problem Statement

`HomePage` is the #1 remaining debt area in `src/components/` (**3,836 lines** across 4 CSS modules + `HeroCinemaPlayer.tsx`):
- **129 raw `#hex` literals in CSS** (`65` in `HeroCinemaPlayer.module.css`, `49` in `HomePage.module.css`, `7` in `ScrollingTextWall.module.css`, `4` in `pixzen/pixzen.module.css`, plus `2` in `HeroCinemaPlayer.tsx` — 127–131 total).
- **18 decorative gradients**, **14 `backdrop-filter` blurs**, **26 `uppercase` labels**, **9 pill shapes (`9999px`)**, **6 `translateY` hover lifts**, and **8 infinite animations** (including marquee/ghost scrolling word walls).
- **Visual noise on landing**: floating ghost words behind the hero (`ScrollingTextWall`), glowing backdrops and blurred chips over `HeroCinemaPlayer`, uppercase pill CTAs, and heavy card shadows/gradients in feature, pricing, and FAQ sections.

## Goals & Non-Goals

### Goals
1. **Apple / Vercel / Linear landing aesthetic (`HomePage.module.css`, `pixzen/pixzen.module.css`)**:
   - Let large, tight-tracked `Geist` display typography (`-0.035em` tracking, `1.05` line-height, `text-wrap: balance`) and generous negative space (`var(--spacing-section)` `96px`) lead the composition.
   - Crisp `8px` (`--rounded-md`) primary ochre CTA (`--color-accent`) and quiet `1px` hairline secondary actions — zero `9999px` pill CTAs, zero `uppercase` labels, zero `translateY` hover lifts.
   - Flatten feature, pricing, review, and FAQ blocks to true-neutral `1px` hairline surfaces (`--color-canvas`, `--color-surface`, `--color-surface-elevated`) with `tabular-nums` pricing and zero decorative gradients or shadows.
   - Preserve mobile 2-line hero headline lock (`min-height: 2.3em`, `max-width: 9.5em` under `@media (max-width: 768px)`) asserted by `HomePage.test.tsx`.
2. **`HeroCinemaPlayer` (`HeroCinemaPlayer.tsx`, `HeroCinemaPlayer.module.css`)**:
   - Strip glowing backdrops, decorative gradients, and `backdrop-filter` blurs.
   - Frame the product preview with a crisp `1px solid var(--color-hairline)` border and `var(--rounded-lg)`.
   - Preserve functional high-contrast dark subtitle backing (`rgba(0, 0, 0, 0.78)`) over video frames for legibility, and apply `--color-word-highlight-*` to saved/highlighted phrases in the interactive preview.
   - Remove the 2 raw `#hex` literals in `HeroCinemaPlayer.tsx`.
3. **Calm `ScrollingTextWall` (`ScrollingTextWall.module.css`, `pixzen/pixzen.module.css`)**:
   - Eliminate all infinite marquee/scrolling animations (`@keyframes` infinite loops) on `ScrollingTextWall` and `BrandMarquee` — render as calm, static typographic / hairline-row framing with zero decorative loops.
4. **Complete Legacy Debt Sweep in HomePage**:
   - **0** raw `#hex` literals across all 4 `HomePage/` CSS modules and `HeroCinemaPlayer.tsx` (down from 129+).
   - **0** decorative gradients (down from 18), **0** `backdrop-filter` blurs (down from 14), **0** `translateY` hover lifts (down from 6), **0** `9999px` pills (down from 9), **0** `uppercase` labels (down from 26), **0** infinite animations (down from 8), and normalized `z-index` tokens.
   - Zero changes to routing, auth CTAs, `HomeDemoModal` playback, or `DynamicText` hero phrase rotation.

### Non-Goals
- Changing landing copy, pricing tiers, FAQ content, or `SEO` metadata.
- Refactoring `AdminDashboard`, `SongsPage`, `LoginPage`, `TextPasteHighlighter`, `Subscribe`, or `SubtitlesPage` (handled in the final long-tail sweep before Phase 4).

## Verification Plan

1. **Typecheck & Full Tests**:
   - `npx tsc --noEmit`
   - `CI=true npm test -- --watchAll=false` (including `HomePage.test.tsx`)
2. **Deterministic Guards & Debt Audit**:
   - `.harness/scripts/check-design-tokens.sh` (0 violations)
   - Static audit across `HomePage/` CSS & `HeroCinemaPlayer.tsx` confirming **0** raw `#hex`, **0** gradients, **0** `backdrop-filter`, **0** `translateY(-` hover lifts, **0** `9999px` pills, **0** `uppercase`, and **0** infinite animations.
3. **Build & Lint**:
   - `npm run build`
   - `npx eslint` on modified `HomePage/` TS/TSX files.

## Allowed files

- `context/feature_specs/109_ui_redesign_phase3g_homepage.md`
- `substreamedu-frontend/src/components/HomePage/HomePage.module.css`
- `substreamedu-frontend/src/components/HomePage/HeroCinemaPlayer.tsx`
- `substreamedu-frontend/src/components/HomePage/HeroCinemaPlayer.module.css`
- `substreamedu-frontend/src/components/HomePage/ScrollingTextWall.module.css`
- `substreamedu-frontend/src/components/HomePage/pixzen/pixzen.module.css`

# Spec 114: Unslop Web Floor Sweep, Action-First Dashboard & Quiet Instrument HomePage

- **Status**: Completed
- **Author**: Antigravity (requested by user)
- **Date**: 2026-12-12
- **Design Contract**: [`DESIGN.md`](file:///Users/test/Desktop/substreamedu-go/DESIGN.md) ("Quiet Instrument")

---

## Context & Problem Statement

Auditing `substreamedu-frontend/src/` with `unslop-anything detect --platform web` and against [`DESIGN.md`](file:///Users/test/Desktop/substreamedu-go/DESIGN.md) surfaced **256 findings across 93 of 298 files** (76 `noticeable`, 180 `minor`), plus two high-traffic screens that still exhibit "AI-generated" UI patterns:

1. **Web Floor / Accessibility regressions (82 findings)**:
   - `43 × clickable-div` (`<div>`/`<span>` with `onClick` unreachable by keyboard/screen readers, including canonical primitives `ui/Row.tsx`, `ui/ExpandCard.tsx`, `shared/SearchableSelect.tsx`, `BooksPage`, `AdminDashboard`, and 21 instances in `VideoPage`).
   - `16 × focus-removed` (`outline: none` without `:focus-visible` replacement) and `12 × hover-no-focus`.
   - `11 × placeholder-label` (inputs without `<label>` or `aria-label`).
   - `3 × oops-error` ("Oops" / "Something went wrong" without actionable cause/recovery in `VideoPlayer.tsx`, `SongSearchPlayer.tsx`, `SubtitleViewer.tsx`).
   - `3 × slop-gradient` (purple/indigo/pink gradients in `BooksPage/data/curatedBooks.ts`), `8 × glow-shadow`, `1 × invented-stat` (`TelegramBotPage.tsx`), `1 × tracked-caps-label` (`TextPasteHighlighter.tsx`), `13 × reduced-motion` (including `ui/modal.module.css`), `17 × animate-layout` (including `ui/DueForecastChart.module.css`).
2. **DashboardPage ("calm generated dashboard" tell)**:
   - Opens with a generic `Choose your <do>learning</do> format` title with an accent word, `iconSquircle` tinted icon boxes on every card, a banned `primaryPillBtn` (`DESIGN.md §5`), and 4 equal marketing-style format cards competing with the learner's actual daily task.
3. **HomePage (conflicts with `DESIGN.md §7/§10`)**:
   - Uses two infinite `BrandMarquee` bands, scroll-parallax `ScrollingTextWall`, 1.9s morphing `DynamicText` headline, eyebrow label, `heroSocialDot` + `No credit card` reassurance note, `Sparkles` icon in the demo dock, `whileInView` stagger, and `glow-shadow` rules.
4. **Harness & Doc Drift**:
   - `DESIGN.md §3.1` still cites "2,054 hard-coded `#hex` literals" even though raw hex count in `src/components/**/*.css` is now `0`.
   - `.harness/scripts/check-design-tokens.sh` catches raw hex, banned Tailwind palettes, and emojis, but does not yet guard against `focus-removed` (`outline: none` without focus replacement), `oops-error`, or `glow-shadow` regressions on new diffs.

---

## Design It Twice

### Option A: Monolithic Frontend Rewrite
Rewrite all 93 touched files and every page layout in one pass.
- **Pros**: Single commit.
- **Cons**: Massive blast radius, high risk of breaking routes/handlers/tests, impossible to review or bisect cleanly.

### Option B: 3-Stage Sequential Rollout (Chosen)
1. **Stage 1 — Web Floor & Anti-Slop Sweep**: Fix all `noticeable` accessibility/UX defects (`clickable-div`, `focus-removed`, `placeholder-label`, `oops-error`, `slop-gradient`), `glow-shadow`, `invented-stat`, and canonical UI primitive defects (`Row`, `ExpandCard`, `modal.module.css`, `DueForecastChart.module.css`). Preserve all existing DOM wiring, props, routes, and `data-testid`s.
2. **Stage 2 — Action-First `DashboardPage` & Quiet Instrument `HomePage`**:
   - **`DashboardPage`**: Shift from "Choose your learning format" + uniform bento cards to an **Action-First Today** layout: lead with the learner's immediate task (pending homework / FSRS review queue + 7-day forecast + resume last video/book), replace `iconSquircle` + `primaryPillBtn` with flat `DESIGN.md` buttons/tokens, and present the remaining learning formats (`Songs`, `Books`, `Texts`, `Dictionary`, `Groups`, `Telegram`) as clean, scannable `RowList` / `Row` items (`DESIGN.md §4.3`).
   - **`HomePage`**: Remove decorative infinite `BrandMarquee` bands, scroll parallax, `DynamicText` headline morphing, `Sparkles` icon, `heroSocialDot`, and `glow-shadow`. Lead with a crisp static headline, clear value proposition, primary CTA + live `HeroCinemaPlayer`, and clean non-staggered feature sections aligned with `DESIGN.md`.
3. **Stage 3 — Harness Anti-Drift Guard & Doc Sync**:
   - Update `DESIGN.md` to remove the obsolete "2,054 raw `#hex`" note.
   - Extend `.harness/scripts/check-design-tokens.sh` (diff-scoped) to flag new `oops-error` copy and `outline: none` / `outline: 0` removals without `:focus-visible` protection, and verify with `make harness-test`.

**Decision**: Choose **Option B** because each stage is independently testable through existing React Testing Library seams, keeps all APIs/routes/business logic untouched, and directly eliminates the highest-impact user pain first.

---

## Requirements & Architecture

- **Backend / DB / API impact**: **None**. Zero changes to Go services, migrations, or OpenAPI contracts.
- **Routing & Wiring**: All existing routes (`/`, `/dashboard`, `/videos`, `/books`, `/songs`, `/dictionary`, `/learning`, `/groups`, `/youtube-demo`, `/songs-demo`, `/texts-demo`), `data-testid` attributes, and handlers remain intact.
- **Design System**: Strict adherence to [`DESIGN.md`](file:///Users/test/Desktop/substreamedu-go/DESIGN.md) (`Geist` + `Geist Mono`, monochrome neutrals + single ochre `--color-accent`, zero raw `#hex`, zero UI emojis, `≤ 250ms` motion, `prefers-reduced-motion`).
- **Accessibility**:
  - Replace clickable `<div>`/`<span>` elements with native `<button type="button">` (or semantic `<a href>` / `<Link>`) wherever structurally valid, preserving styling and keyboard behavior.
  - Replace bare `outline: none` with `:focus-visible { outline: 2px solid var(--color-focus-ring); outline-offset: 2px; }`.
  - Ensure every input has a visible `<label htmlFor>` or explicit `aria-label`.
  - Replace "Oops" / "Something went wrong" strings with specific, active-voice messages and a clear recovery action.

---

## Verification Plan

1. **TypeScript & Unit Tests**: `cd substreamedu-frontend && npx tsc --noEmit && CI=true npm test -- --watchAll=false`
2. **Unslop Detector Delta**: `npx --yes unslop-anything detect --platform web substreamedu-frontend/src/` — target **0 `noticeable` findings** (down from 76) and zero `oops-error`, `slop-gradient`, `glow-shadow`, `invented-stat`, `tracked-caps-label`, `welcome-back`.
3. **Harness & Design Guards**:
   - `.harness/scripts/check-design-tokens.sh`
   - `ALLOW_PROTECTED_CHANGES=true ./verify.sh` (when `.harness/` is modified in Stage 3)
   - `make harness-test`

---

## Allowed files

- `context/feature_specs/114_unslop_web_floor_and_action_first_redesign.md`
- `context/progress_tracker.md`
- `DESIGN.md`
- `.harness/scripts/check-design-tokens.sh`
- `.harness/tests/test-harness.sh`
- `substreamedu-frontend/src/components/ui/**`
- `substreamedu-frontend/src/components/shared/**`
- `substreamedu-frontend/src/components/DashboardPage/**`
- `substreamedu-frontend/src/components/HomePage/**`
- `substreamedu-frontend/src/components/VideoPage/**`
- `substreamedu-frontend/src/components/BooksPage/**`
- `substreamedu-frontend/src/components/AdminDashboard/**`
- `substreamedu-frontend/src/components/DictionaryItemsPage/**`
- `substreamedu-frontend/src/components/GroupsPage/GroupBoardPanel.module.css`
- `substreamedu-frontend/src/components/LanguageSelector/**`
- `substreamedu-frontend/src/components/LearningPage/**`
- `substreamedu-frontend/src/components/LoginPage/**`
- `substreamedu-frontend/src/components/SongsPage/**`
- `substreamedu-frontend/src/components/Subscribe/styles/layout.module.css`
- `substreamedu-frontend/src/components/SubtitleViewer/**`
- `substreamedu-frontend/src/components/SubtitlesPage/css/SubtitlesPage.module.css`
- `substreamedu-frontend/src/components/TelegramBotPage/**`
- `substreamedu-frontend/src/components/TextPasteHighlighter/**`

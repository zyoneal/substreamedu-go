# Spec 102: UI Redesign Phase 2 — Shell, Navigation, Spacing & Z-Index Normalization

- **Status**: Completed
- **Author**: Antigravity (requested by user)
- **Date**: 2026-12-06
- **Design Contract**: [`DESIGN.md`](file:///Users/test/Desktop/substreamedu-go/DESIGN.md) ("Quiet Instrument" — Phase 2 of 4)

## Context & Problem Statement

Phase 1 established the true-neutral dual-surface tokens (`src/styles/tokens.css`), self-hosted `Geist` / `Geist Mono`, the canonical typography role scale (`src/typography.css`), and cleaned Tailwind bindings.

Now the application shell and navigation layer still carry pre-redesign clutter and token drift:
1. **Header (`Header.tsx` / `Header.module.css`)**: 1,049 lines of CSS with 18 hard-coded `#hex` literals, ad-hoc `z-index` values (`1000`, `9998`, `9999`), permanent bottom border even at scroll `y = 0`, pill-shaped buttons/nav chrome, uppercase logo text, and a blurred mobile bottom-sheet scrim (`backdrop-filter: blur(14px)`).
2. **Floating Telegram button (`TelegramFloatingButton.tsx`)**: Floats permanently in the bottom-right corner over page content (colliding with book cards, channel rows, and mobile controls).
3. **`PageHeader` (`src/components/ui/PageHeader.*`)**: Renders an uppercase wide-tracked mono eyebrow (`letter-spacing: 0.14em`), a permanent bottom hairline divider that stacks redundantly above content hairlines, and off-grid spacing (`20px` / `28px` / `10px`).
4. **Global modal backdrop & z-index (`src/components/ui/modal.module.css`)**: Uses `z-index: 10000`, `backdrop-filter: blur(12px)`, and 23 hard-coded `#hex` literals.
5. **Shell viewport height & live reference**: `App.tsx` uses `min-h-screen` (`100vh`) instead of `100dvh`; `/ui-kit` (`DesignSystemPage`) still displays legacy `e-Ukraine` / `Pixzen` / `Espresso` labels.

## Goals & Non-Goals

### Goals
1. **56px minimalist sticky header with hairline-on-scroll** (`Header.tsx`, `Header.module.css`):
   - Height `56px`, sticky at `z-index: var(--z-sticky)`.
   - Translucent background (`color-mix(in srgb, var(--color-canvas) 85%, transparent)` + `backdrop-filter: blur(12px) saturate(180%)` — the single justified translucency in `DESIGN.md §5`, with solid fallback under `prefers-reduced-transparency`).
   - Bottom hairline (`1px solid var(--color-hairline)`) appears **only when scrolled** (`window.scrollY > 4`, passive scroll listener).
   - Desktop nav: plain text links (`14px`, weight `500`, sentence case, `--color-mute` -> `--color-ink` on hover/active with a subtle 2px bottom indicator; zero pill backgrounds).
   - Actions (Sign In / language selector / user profile): `border-radius: var(--rounded-md)` (8px), sentence case, clean `:hover`, `:focus-visible`, and `:active` (`scale(0.98)`, `100ms`).
   - Mobile bottom sheet: solid scrim (`rgba(0, 0, 0, 0.4)`, no blur), `z-index: var(--z-overlay)` / `var(--z-modal)`.
2. **Relocate Telegram support link (remove floating button)**:
   - Remove `<TelegramFloatingButton />` from `App.tsx` and `src/components/ui/index.ts`, and delete `TelegramFloatingButton.tsx` + `TelegramFloatingButton.module.css`.
   - Expose the Telegram support link (`https://t.me/substreamEdu`, `target="_blank"`, `rel="noopener noreferrer"`) cleanly inside the Header's utility controls (desktop) and mobile bottom sheet so it remains one click away without floating over content.
3. **Rebuild `PageHeader` (`src/components/ui/PageHeader.*`)**:
   - `title-1` (`32px`, weight `600`, `line-height: 1.15`, `letter-spacing: -0.025em`, `text-wrap: balance`).
   - Single-line `body` subtitle (`16px`, `--color-body`, `max-width: 68ch`).
   - Optional `eyebrow` styled as quiet sentence-case `caption` (`13px`, `--color-mute`, no uppercase, no wide tracking).
   - Right-aligned `actions` on baseline; **no bottom hairline divider** (sections separate by whitespace: `margin-bottom: var(--spacing-xxl)` / `32px`).
   - All gaps/margins strictly on the 4/8px spacing grid (`8px`, `12px`, `16px`, `32px`).
4. **Shell container, viewport & z-index normalization**:
   - `App.tsx`: switch `min-h-screen` to `min-h-[100dvh]`.
   - Normalize all `z-index` values in `Header.module.css` and `modal.module.css` to `tokens.css` variables (`--z-raised`, `--z-sticky`, `--z-overlay`, `--z-modal`, `--z-popover`).
   - Update `modal.module.css` scrim to solid `rgba(0, 0, 0, 0.4)` (no blur) and `200ms` enter / `150ms` exit transitions.
5. **Hard-coded `#hex` sweep in all touched modules**:
   - Eliminate all **18** raw `#hex` literals in `Header.module.css` and all **23** raw `#hex` literals in `modal.module.css` (41 total in Phase 2; remaining ~2,013 tracked for Phase 3 page specs).
6. **Keep `/ui-kit` reference accurate**:
   - Update `DesignSystemPage.tsx` labels/copy from `e-Ukraine & JetBrains Mono` / warm Pixzen/Espresso descriptions to `Geist & Geist Mono` / Light Default & Dark Cinema so `/ui-kit` reflects Phase 1–2 accurately.

### Non-Goals (Deferred to Phase 3 & 4)
- Refactoring `Button`, `Card`, `Input`, `Badge`, `SegmentedControl`, or adding `Row` (Phase 3).
- Page-level refactors of Books, Videos, Dictionary, Dashboard, Learning, Home, or `VideoPlayerPopover.module.css` (Phase 3).
- Any backend, API, routing, auth, or `package.json` changes.

## Verification Plan

1. **Unit tests**:
   - Update/expand `Header.test.tsx`: verify hairline-on-scroll toggle (`data-scrolled="true"`), Telegram support link accessibility in header/mobile menu, keyboard focusability, and auth/unauth navigation parity.
   - Update `uiPrimitives.test.tsx`: verify `PageHeader` renders without bottom hairline and with sentence-case eyebrow/title/subtitle/actions.
   - Run full frontend suite (`CI=true npm test -- --watchAll=false`) and `npx tsc --noEmit`.
2. **Deterministic guards**:
   - `.harness/scripts/check-design-tokens.sh` (0 raw hex, 0 banned Tailwind classes, 0 emojis).
   - Verify `grep -cE '#[0-9a-fA-F]{3,6}\b' Header.module.css modal.module.css PageHeader.module.css` returns `0` for all three.
   - Verify no raw `z-index: 1000` / `9998` / `9999` / `10000` remain in touched files.
3. **Production build & visual check**:
   - `npm run build` clean; capture desktop (`1440x900`) and mobile (`390x844`) screenshots if local stack is running.

## Allowed files

- `context/feature_specs/102_ui_redesign_phase2_shell_nav_spacing.md`
- `substreamedu-frontend/src/App.tsx`
- `substreamedu-frontend/src/App.test.tsx`
- `substreamedu-frontend/src/components/Header.tsx`
- `substreamedu-frontend/src/components/Header.module.css`
- `substreamedu-frontend/src/components/Header.test.tsx`
- `substreamedu-frontend/src/components/ui/PageHeader.tsx`
- `substreamedu-frontend/src/components/ui/PageHeader.module.css`
- `substreamedu-frontend/src/components/ui/TelegramFloatingButton.tsx`
- `substreamedu-frontend/src/components/ui/TelegramFloatingButton.module.css`
- `substreamedu-frontend/src/components/ui/modal.module.css`
- `substreamedu-frontend/src/components/ui/index.ts`
- `substreamedu-frontend/src/components/ui/uiPrimitives.test.tsx`
- `substreamedu-frontend/src/components/DesignSystemPage/DesignSystemPage.tsx`
- `substreamedu-frontend/src/components/DesignSystemPage/DesignSystemPage.module.css`

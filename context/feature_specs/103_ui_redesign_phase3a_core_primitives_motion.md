# Spec 103: UI Redesign Phase 3A — Core UI Primitives & Motion Presets

- **Status**: Completed
- **Author**: Antigravity (requested by user)
- **Date**: 2026-12-06
- **Design Contract**: [`DESIGN.md`](file:///Users/test/Desktop/substreamedu-go/DESIGN.md) ("Quiet Instrument" — Phase 3A of 4)

## Context & Problem Statement

Phases 1 and 2 established the true-neutral tokens, self-hosted `Geist` / `Geist Mono`, typography role scale, 56px sticky header, rebuilt `PageHeader`, and normalized modal/z-index shell.

Before sweeping individual pages (Phase 3B+), the foundational UI Kit primitives in `src/components/ui/` still carry pre-redesign styling:
1. **`Button` (`button.tsx`)**: Uses pill radii (`rounded-full`), hover lifts (`hover:-translate-y-px`), and a tinted `accent` variant instead of solid muted ochre for the single primary action.
2. **`Card` (`card.tsx`)**: Uses `rounded-2xl`/`rounded-3xl`, `shadow-subtle`, and `hover:-translate-y-0.5` lifts, encouraging heavy nested boxes.
3. **`Badge` (`Badge.tsx`)**: Uses pill shapes (`rounded-full`), `uppercase`, `tracking-wider`, and loud colored fills/borders on status and FSRS variants.
4. **`Input` / `Textarea` (`input.tsx`)**: Uses `rounded-lg` (`12px`) instead of `rounded-md` (`8px`) and lacks an explicit error/invalid styling path.
5. **No `Row` primitive**: Pages lack an open-canvas list item primitive with hairline separators and `tabular-nums` metadata, forcing Phase 3B refactors to either keep card grids or invent ad-hoc list CSS.
6. **No shared motion presets**: Framer Motion springs (`damping`, `stiffness`, `duration`) are duplicated ad-hoc across 28 components.

## Goals & Non-Goals

### Goals
1. **Shared Motion Presets (`src/lib/motion.ts`)**:
   - Centralize canonical Framer Motion transitions per `DESIGN.md §7`:
     - `spring`: `{ type: 'spring', bounce: 0, duration: 0.25 }` (critically damped default, zero overshoot).
     - `springFlick`: `{ type: 'spring', bounce: 0.15, duration: 0.3 }` (momentum/flick interactions only).
     - `fadeTransition`: `{ duration: 0.15, ease: [0.23, 1, 0.32, 1] }`.
     - `overlayTransition`: `{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }`.
     - `exitTransition`: `{ duration: 0.15, ease: [0.4, 0, 1, 1] }`.
   - Zero infinite decorative animations.
2. **`Button` (`src/components/ui/button.tsx`)**:
   - **Zero hover lifts** (`hover:-translate-y-px` removed completely).
   - Crisp `rounded-md` (`8px`) across `sm` (`32px`), `default` (`36px`), `lg` (`44px`), and `icon` (`36×36`, `44px` on `max-sm:`). Keep `square` aliased to `default` for caller compatibility.
   - Subtle surface/border hover shifts + tactile `:active` (`scale-[0.98]`, `100ms`), `disabled:opacity-40`, and uniform `2px` `focus-visible` ring.
   - `accent` variant uses solid muted ochre (`bg-accent text-on-accent border-accent hover:bg-accent-light`) for primary CTAs; `secondary` and `outline` use quiet hairline borders with `hover:bg-surface-hover`.
3. **`Card` (`src/components/ui/card.tsx`)**:
   - **Zero hover lifts** and **zero decorative shadows**.
   - Flat neutral surface with `rounded-lg` (`12px`) and `1px` hairline border (`plain` / `default`), optional `muted` fill-only variant (`bg-surface-elevated border-transparent`), and `interactive` (subtle `hover:border-hairline-strong hover:bg-surface-elevated` + `active:scale-[0.99]`).
   - Preserve `bento`, `elevated`, and `dashed` as TypeScript-compatible aliases mapped to flat hairline styles so existing pages compile cleanly until Phase 3B replaces them.
   - Align `CardTitle` with `title-3` (`18px`, `font-semibold`, `-0.01em`).
4. **`Input` & `Textarea` (`src/components/ui/input.tsx`)**:
   - `rounded-md` (`8px`), `h-9` (`36px`, `h-10` on mobile), `border-hairline`, `bg-surface`, `placeholder:text-mute`.
   - Focus: `focus-visible:border-ink focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2 focus-visible:ring-offset-canvas`.
   - Support `aria-invalid` / `invalid` error border (`border-danger`).
5. **`Badge` (`src/components/ui/Badge.tsx`)**:
   - Drop `rounded-full`, `uppercase`, and `tracking-wider`.
   - Compact `rounded-sm` (`6px`), sentence case, `12px` / `500`, neutral `bg-surface-soft border-hairline text-body` by default.
   - `cefr`: `font-mono tabular-nums text-ink` on `bg-surface-soft`.
   - Semantic & FSRS variants (`srs-new`, `srs-learning`, `srs-mastered`, `success`, `danger`, `warning`): quiet neutral tint with a `6px` semantic status dot (`aria-hidden="true"`), avoiding loud colored badge fills.
6. **New `Row` & `RowList` Primitives (`src/components/ui/Row.tsx`, `Row.module.css`)**:
   - Open-canvas list item: `min-height: 48px`, `12px 16px` padding, `1px solid var(--color-hairline)` bottom separator (zero outer card box/shadow).
   - Slots: `leading`, `title`, `subtitle`, right-aligned `meta` (`font-variant-numeric: tabular-nums`), `trailing`.
   - Interactive mode (`onClick` or `interactive`): `@media (hover: hover)` wash (`var(--color-surface-hover)`), `focus-visible` ring, zero lift.
   - Exported from `src/components/ui/index.ts`.
7. **Live `/ui-kit` & Unit Tests**:
   - Add `RowList` / `Row` specimen to `DesignSystemPage.tsx` and update its card/badge showcase to sentence case.
   - Expand `uiPrimitives.test.tsx` to verify zero hover lifts, zero pill shapes on `Button`/`Badge`, zero `uppercase` on `Badge`, zero raw `#hex`, `Row` interaction & `tabular-nums`, and `motion.ts` preset bounds.

### Non-Goals (Deferred to Phase 3B+)
- Page-level refactors (Books, Videos, Dictionary, Dashboard, Learning, Home, `VideoPlayerPopover.module.css`).
- Sweeping the remaining ~2,013 legacy `#hex` literals in page CSS modules (handled per-page in Phase 3B+).
- Any backend, API, routing, or `package.json` changes.

## Verification Plan

1. **Typecheck & Unit Tests**:
   - `npx tsc --noEmit`
   - `CI=true npm test -- --watchAll=false` (including expanded `uiPrimitives.test.tsx`)
2. **Deterministic Guards**:
   - `.harness/scripts/check-design-tokens.sh` (0 raw hex, 0 banned Tailwind classes, 0 emojis).
   - Static check confirming zero `translate-y` hover lifts, zero `infinite` animations, and zero raw `#hex` literals in all touched files.
3. **Production Build & Lint**:
   - `npm run build`
   - `npx eslint` on all touched TS/TSX files.

## Allowed files

- `context/feature_specs/103_ui_redesign_phase3a_core_primitives_motion.md`
- `substreamedu-frontend/src/lib/motion.ts`
- `substreamedu-frontend/src/components/ui/button.tsx`
- `substreamedu-frontend/src/components/ui/card.tsx`
- `substreamedu-frontend/src/components/ui/input.tsx`
- `substreamedu-frontend/src/components/ui/Badge.tsx`
- `substreamedu-frontend/src/components/ui/Row.tsx`
- `substreamedu-frontend/src/components/ui/Row.module.css`
- `substreamedu-frontend/src/components/ui/index.ts`
- `substreamedu-frontend/src/components/ui/uiPrimitives.test.tsx`
- `substreamedu-frontend/src/components/DesignSystemPage/DesignSystemPage.tsx`

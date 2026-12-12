# Spec 98: Design System Unification, Dual-Surface Code UI Kit, Design-Scaling Skill & Visual E2E Loop

- **Status**: Completed
- **Author**: Antigravity (requested by user)
- **Date**: 2026-11-28
- **ADR**: ADR-174

## Context & Problem Statement

An audit of `substreamedu-frontend/` against modern AI-assisted Design System Scaling principles (Stage A unified UI Kit -> Stage B reference-driven scaling -> visual Art-Director review loop) revealed four structural gaps:

1. **Four conflicting visual token eras**: `index.css` mixes Electric Cobalt (`#0045e6`) and Acid Yellow (`#faf92f`), `tailwind.config.js` retains indigo glow shadows (`rgba(99,102,241,...)`) violating `ui_context.md §5`, `HomePage.module.css` uses inverted legacy variable aliases (`--black: #f5f3ef; --cream: #0a0a0a;`), and a dead 709-line duplicate `HomePage/css/HomePage.module.css` is imported only by `TelegramFloatingButton.tsx`.
2. **Abandoned core UI Kit primitives**: While Specs 86–92 built 14 tactile spring motion components under `src/components/ui/`, the foundational primitives (`button.tsx`, `card.tsx`, `input.tsx`) still hardcode white/black/cobalt hex values and are barely used, forcing every page to reinvent buttons, cards, badges, and headers (31,073 lines across 62 CSS modules, 2,352 raw hex hits).
3. **No live UI Kit showcase, project design-scaling skill, or visual/token guardrails**: There is no `/ui-kit` playground to inspect both **Pixzen Light Editorial** and **Warm Cinematic Espresso** surfaces side-by-side, no project-specific `substreamedu-design-scaling` skill encoding our UI Kit and Frankie reference workflow, no diff-scoped token guard in `.harness/`, and no screenshot capture in `.harness/e2e/browser-smoke.mjs`.
4. **Lagging screens**: Public/high-visibility screens like `StudentLessonPage` (19 inline styles, cobalt `#0045e6`/`#60a5fa` accents, not wired to `usePixzenTheme`) and `NotFoundPage` fall outside the dual-surface editorial design system.

## Design It Twice

### Option A: Pure Documentation + Linter Only
- Keep existing `button.tsx`/`card.tsx`/`input.tsx` as-is, only update `ui_context.md` and add a hex grep script.
- **Rejected**: Without real dual-surface token-driven primitives and a live `/ui-kit` showcase, developers and AI agents still have no reusable building blocks and will continue writing custom `.btnPrimary`/`.card` CSS per page.

### Option B: Canonical Dual-Surface Tokens + Code-First UI Kit + Project Scaling Skill + Automated Guards (Chosen)
- Centralize all Warm Cinematic Espresso & Pixzen Light Editorial tokens in `src/styles/tokens.css` with `[data-surface="espresso"]` and `[data-surface="pixzen"]` scoping so any component or subtree renders natively on either surface.
- Rebuild `Button`, `Card`, `Input` (+ `Textarea`) and add `Badge`, `PageHeader`, `EmptyState`, `Skeleton`, and barrel `src/components/ui/index.ts`, showcased on a live `/ui-kit` playground with dual-surface & split-view toggles.
- Add `.harness/scripts/check-design-tokens.sh` (diff-scoped anti-drift guard with mutation tests in `test-harness.sh`), screenshot capture in `.harness/e2e/browser-smoke.mjs`, and `.agents/skills/substreamedu-design-scaling/SKILL.md`.
- Upgrade `StudentLessonPage`, `NotFoundPage`, `TelegramFloatingButton`, and dead CSS cleanup as immediate proof of the unified system.
- **Chosen because**: Maximum locality of change (backward-compatible CSS variables), zero new npm dependencies, testability via unit tests + harness mutation tests + headless Chromium E2E, and instant leverage for all future screens.

## Requirements & Architecture

1. **Canonical Token Contract (`src/styles/tokens.css`)**:
   - Defines `:root, [data-surface="espresso"]` (Warm Cinematic Espresso Dark) and `body.pixzen, [data-surface="pixzen"]` (Pixzen Light Editorial) with semantic surface, ink, hairline, primary, accent (`#f59e0b` dark / `#b45309` light), focus ring, FSRS/status, spacing, radius, and motion tokens.
   - Ensures WCAG AA contrast for muted copy on Pixzen light canvas (`#6b6862` on `#f5f3ef` >= 5.1:1).
   - Removes legacy indigo glow shadows from `tailwind.config.js`, removes dead `.lenis` rules from `pixzen.css`, migrates `TelegramFloatingButton` to its own tokenized CSS module, deletes dead `HomePage/css/HomePage.module.css`, and replaces `#0045e6` fallbacks in `src/components/ui/*.module.css` with semantic tokens.
2. **Code-First UI Kit (`src/components/ui/`)**:
   - Tokenized `Button`, `Card`, `Input`, `Textarea`, `Badge`, `PageHeader`, `EmptyState`, `Skeleton`, plus `index.ts` barrel export.
   - Unit tests (`uiPrimitives.test.tsx`) covering variants, accessibility roles, refs, disabled/loading states, and zero raw hex classes.
3. **Interactive `/ui-kit` Design System Showcase (`src/components/DesignSystemPage/`)**:
   - Route `/ui-kit` rendering live tokens, typography scale, spacing/radius guide, all foundation primitives, and interactive spring motion primitives under live `Pixzen Light` / `Cinematic Espresso` / `Split Compare` modes.
4. **Lagging Screen Upgrades**:
   - `StudentLessonPage`: wired to `usePixzenTheme()`, zero inline `style={{}}`, zero cobalt `#0045e6`/`#60a5fa`, uses UI Kit `Badge`, `Button`, `EmptyState`, and `SegmentedControl` for section tabs, crisp print layout preserved.
   - `NotFoundPage`: wired to `usePixzenTheme()`, uses `EmptyState` and `Button` with quick recovery navigation.
5. **Project Skill & Harness Guardrails**:
   - `.agents/skills/substreamedu-design-scaling/SKILL.md` encoding the SubStreamEdu UI Kit, dual-surface contract, Frankie reference workflow, editorial visual prompt bible, and visual E2E checklist.
   - `.harness/scripts/check-design-tokens.sh` (diff-scoped guard wired into `verify.sh` + mutation tests in `.harness/scripts/test-harness.sh`).
   - `.harness/e2e/browser-smoke.mjs`: adds `CAPTURE_SCREENSHOTS=true` CDP screenshot capture into `.harness/e2e/screenshots/` (gitignored) and `/ui-kit` + `/not-found-404-check` smoke verification.
   - Updated `context/ui_context.md`, `context/progress_tracker.md`, and `.gitignore`.

## Allowed files

- `context/feature_specs/98_design_system_unification_ui_kit_and_visual_loop.md`
- `context/progress_tracker.md`
- `context/ui_context.md`
- `.gitignore`
- `.agents/skills/substreamedu-design-scaling/SKILL.md`
- `.harness/scripts/check-design-tokens.sh`
- `.harness/scripts/test-harness.sh`
- `.harness/e2e/browser-smoke.mjs`
- `verify.sh`
- `substreamedu-frontend/tailwind.config.js`
- `substreamedu-frontend/src/index.css`
- `substreamedu-frontend/src/styles/tokens.css`
- `substreamedu-frontend/src/styles/pixzen.css`
- `substreamedu-frontend/src/App.tsx`
- `substreamedu-frontend/src/routes/routes.tsx`
- `substreamedu-frontend/src/components/HomePage/css/HomePage.module.css`
- `substreamedu-frontend/src/components/ui/**`
- `substreamedu-frontend/src/components/DesignSystemPage/**`
- `substreamedu-frontend/src/components/LessonPage/StudentLessonPage.tsx`
- `substreamedu-frontend/src/components/LessonPage/StudentLessonPage.module.css`
- `substreamedu-frontend/src/components/LessonPage/StudentLessonPage.test.tsx`
- `substreamedu-frontend/src/components/NotFoundPage/**`

## Acceptance Criteria

1. `src/styles/tokens.css` is the single source of truth for Espresso & Pixzen surfaces; `tailwind.config.js` has zero indigo glow or acid-yellow hex literals; dead `HomePage/css/HomePage.module.css` is removed and `TelegramFloatingButton` uses its own tokenized module.
2. `Button`, `Card`, `Input`, `Textarea`, `Badge`, `PageHeader`, `EmptyState`, `Skeleton` work on both surfaces with full unit test coverage and zero raw hex classes.
3. `/ui-kit` renders cleanly in unit tests and live headless Chromium (0 console errors, 0 horizontal overflow on desktop & mobile).
4. `StudentLessonPage` and `NotFoundPage` use Pixzen Light Editorial + UI Kit primitives with zero inline `style={{}}` and passing unit tests.
5. `.harness/scripts/check-design-tokens.sh` passes on clean diff and catches raw-hex / banned-AI-class / UI-emoji mutations in `make harness-test`.
6. `.agents/skills/substreamedu-design-scaling/SKILL.md` passes `.harness/scripts/check-harness-hygiene.sh`.
7. `ALLOW_PROTECTED_CHANGES=true BASE_REF=HEAD ./verify.sh` passes completely, plus `CAPTURE_SCREENSHOTS=true node .harness/e2e/browser-smoke.mjs` succeeds against the live stack.

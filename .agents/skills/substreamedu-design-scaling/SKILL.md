---
name: substreamedu-design-scaling
description: Project-specific Code-First Design System Scaling & Frankie-method workflow for SubStreamEdu. Use whenever designing, redesigning, or scaling any page, modal, or component in substreamedu-frontend/ so every screen stays 100% aligned with Pixzen Light Editorial & Warm Cinematic Espresso tokens and the canonical UI Kit.
---

# SubStreamEdu Design Scaling Skill (Code-First UI Kit + Frankie Method)

This skill encodes SubStreamEdu's two-stage design scaling workflow directly in React + CSS Modules — no Figma handoff required.

## Stage A: Canonical Token & UI Kit Contract (Read Before Building)

1. **Single Source of Truth**: [`DESIGN.md`](file:///Users/test/Desktop/substreamedu-go/DESIGN.md) ("Quiet Instrument") and [`substreamedu-frontend/src/styles/tokens.css`](file:///Users/test/Desktop/substreamedu-go/substreamedu-frontend/src/styles/tokens.css)
   - **Light Default** (`body.pixzen`, `[data-surface="pixzen"]`): pure white `#ffffff`, elevated `#fafafa`, soft `#f5f5f5`, ink `#0a0a0a`, body `#525252`, AA mute `#6b6b6b`, single muted ochre accent `#a34d0a` (primary actions only), quiet amber word-highlight exception (`--color-word-highlight-*`). Activated via `usePixzenTheme()`.
   - **Dark / Cinema** (`:root`, `[data-surface="espresso"]`): near-black `#0a0a0a`, elevated `#171717`, soft `#1a1a1a`, ink `#ededed`, body `#a1a1a1`, mute `#8f8f8f`, ochre accent `#d6a15c`. Use on immersive media surfaces (`/videos`, `/books/:bookId`, embedded players).
   - **Typography**: Self-hosted `Geist` (`400/500/600`) + `Geist Mono` (`400/500`). Sentence case, `tabular-nums`, no uppercase labels.
   - **Subtree scoping**: Add `data-surface="espresso"` or `data-surface="pixzen"` to any container when mixing surfaces intentionally.

2. **Mandatory UI Kit Reuse (`src/components/ui/index.ts`)**:
   - Inspect live components side-by-side at `/ui-kit` before inventing any new CSS.
   - **NEVER** recreate `.btnPrimary`, `.card`, `.input`, `.badge`, `.emptyState`, or `.pageHeader` inside page CSS modules. Import from `../ui`:
     - Foundation: `Button`, `Card` (`default` | `bento` | `elevated` | `interactive` | `dashed`), `Input`, `Textarea`, `Badge` (`cefr`, `srs-new`, `srs-learning`, `srs-mastered`, `accent`, `success`, `danger`), `PageHeader`, `EmptyState`, `Skeleton`, `Modal`, `ConfirmModal`.
     - Physics Motion: `SegmentedControl`, `ToggleSwitch`, `ExpandCard`, `SwipeDeck`, `DynamicText`, `PaginationDots`, `CopyButton`, `LoadingToSuccessButton`, `AnimatedStatValue`, `StorageMeter`, `FileDropZone`, `StreamingText`, `FocusModeToggle`, `ReadAlongText`.

3. **Machine-Enforced Anti-Drift Rules (`.harness/scripts/check-design-tokens.sh`)**:
   - Zero raw `#hex` values in new/edited `.tsx` or `.module.css` under `src/components/`.
   - Zero banned Tailwind AI palette classes (`indigo-*`, `purple-*`, `violet-*`, `fuchsia-*`, `pink-*`, `cyan-*`, `bg-[#...]`, `text-[#...]`, `border-[#...]`).
   - Zero UI emojis in JSX (use crisp `lucide-react` icons).
   - Zero inline `style={{}}` for static colors, typography, or layout — use CSS Module classes bound to `var(--color-*)`, `var(--rounded-*)`, `var(--font-*)`.

## Stage B: Scaling a Page with the "Frankie" Method

When building a new screen or upgrading an existing one:

1. **Collect the 3 Inputs**:
   - **Functional block outline**: ordered list of sections, user goal, and primary CTA.
   - **Frankie references (optional)**: 2–3 reference screenshots/URLs cherry-picking *composition only* (e.g., header rhythm from Reference A, bento density from Reference B, detail panel from Reference C) — never copy their colors or fonts.
   - **Authentic domain copy**: real SubStreamEdu terminology (FSRS, CEFR, synchronized transcript, active recall — zero AI clichés like "Elevate", "Seamless", "Unleash", "Next-Gen").
2. **Map Every Block to the UI Kit**:
   - Header -> `<PageHeader>`
   - Section filter / mode switch -> `<SegmentedControl>`
   - Content containers -> `<Card variant="bento" | "interactive">`
   - Status / CEFR / SRS labels -> `<Badge>`
   - Empty / loading / error states -> `<EmptyState>` & `<Skeleton>`
   - Keep page-specific `.module.css` strictly under ~250 lines (grid layout and domain choreography only).
3. **Visual Asset Placeholders & Art Direction Bible**:
   - If a block needs custom imagery, never use generic stock/neon 3D renders. Follow one of two art-direction prompts when invoking `image-generator`:
     - **Cinema Stills (Espresso surface)**: *"35mm anamorphic film still, warm tungsten practical lighting, subtle film grain, deep warm espresso shadows, editorial cinematography, no text, no neon."*
     - **Editorial Illustrations (Pixzen surface)**: *"Minimalist editorial ink and warm risograph illustration on warm off-white paper (#f5f3ef), charcoal linework (#0a0a0a) with restrained warm amber (#b45309) accent, generous negative space, crisp print aesthetic, no text."*

## Stage C: Art-Director Visual Verification & Separate UI Review Pass

Run this as a **distinct review pass** after building (do not mix generation and critique in one step):

1. **Automated checks**:
   - Run `npm test -- --watchAll=false` and `npx tsc --noEmit` inside `substreamedu-frontend/`.
   - Run `.harness/scripts/check-design-tokens.sh` (or `./verify.sh`) to verify zero token drift.
2. **Rendered viewport check (Desktop `1440x900` + Mobile `390x844`)**:
   ```bash
   CAPTURE_SCREENSHOTS=true node .harness/e2e/browser-smoke.mjs
   ```
   Inspect the saved PNGs in `.harness/e2e/screenshots/` (via `read_file`) to verify hierarchy, spacing rhythm, contrast, zero horizontal overflow, and zero header clipping.
3. **UI Craft & Accessibility Review Checklist** *(Vercel Web Interface Guidelines + Emil/Micro-polish)*:
   - **Accessibility**: semantic `<button>`/`<a>` elements (no clickable `<div>`), full keyboard navigation (`Tab`, `Enter`/`Space`, `Esc`), focus trap + return focus in modals/popovers, visible `--color-focus-ring`, `aria-label` on icon-only controls, WCAG AA contrast on both surfaces.
   - **Hit Areas & Mobile Ergonomics**: interactive controls (especially subtitle/book word taps, popover actions, segmented tabs) have `>= 44x44px` touch targets on mobile (`390x844`) with zero accidental overlap.
   - **Micro-interactions & Optical Polish**: feedback begins on `pointer-down` (`150–250ms`, interruptible), popovers animate from trigger `transform-origin`, tooltips use delay/warmup (no instant flicker), icons are optically aligned (`lucide-react`, `strokeWidth={1.75}`, `16px`/`20px`).
   - **Domain Completeness**: verify every required state (`empty`, `loading`, `error`, `disabled`, active) and every domain data point/action is visible — never trade functional clarity for minimalism.

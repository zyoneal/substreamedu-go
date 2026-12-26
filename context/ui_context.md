# SubStreamEdu: UI Context & Design System

> **Canonical Source of Truth:** [`DESIGN.md`](file:///Users/test/Desktop/substreamedu-go/DESIGN.md) ("Quiet Instrument" — ultra-minimalist monochrome design system).
> Token definitions live in [`substreamedu-frontend/src/styles/tokens.css`](file:///Users/test/Desktop/substreamedu-go/substreamedu-frontend/src/styles/tokens.css).

## 1. Visual Themes: True-Neutral Dual Surface System
SubStreamEdu uses two true-neutral tokenized visual surfaces unified by self-hosted `Geist` + `Geist Mono` typography:
1. **Light Default (`body.pixzen`, `[data-surface="pixzen"]` — `/`, `/dashboard`, `/dictionary`, `/books`, `/learning`, `/lesson/:shareToken`, `/subscribe`, `/telegramBot`, `/ui-kit`, 404)**: Pure white canvas (`#ffffff`), subtle neutral elevated surface (`#fafafa`), soft surface (`#f5f5f5`), near-black ink (`#0a0a0a`), body copy (`#525252`), WCAG-AA muted metadata (`#6b6b6b`), and a single muted ochre accent (`#a34d0a`) reserved for primary actions. Activated via `usePixzenTheme()`.
2. **Dark / Cinema (`:root`, `[data-surface="espresso"]` — `/videos` player, `/books/:bookId` reader, embedded players)**: Near-black canvas (`#0a0a0a`), elevated surface (`#171717`), soft surface (`#1a1a1a`), crisp off-white ink (`#ededed`), body (`#a1a1a1`), muted (`#8f8f8f`), and muted ochre accent (`#d6a15c`).

Live side-by-side preview of both surfaces and all primitives is available at `/ui-kit`.

---

## 2. Design Tokens & CSS Variables

### 2.1 Color Palette (`src/styles/tokens.css` -> `tailwind.config.js`)
All colors must reference CSS variables or Tailwind semantic tokens (enforced on git diff by `.harness/scripts/check-design-tokens.sh`):

| Token Name | CSS Variable | Dark / Cinema | Light Default | Semantic Role |
| :--- | :--- | :--- | :--- | :--- |
| **Canvas** | `--color-canvas` | `#0a0a0a` | `#ffffff` | Primary page background |
| **Surface** | `--color-surface` | `#0a0a0a` | `#ffffff` | Default component surface |
| **Surface Elevated** | `--color-surface-elevated` | `#171717` | `#fafafa` | Grouped regions, popovers, input wells |
| **Surface Soft** | `--color-surface-soft` | `#1a1a1a` | `#f5f5f5` | Segmented tracks, skeletons, kbd |
| **Surface Hover** | `--color-surface-hover` | `#1f1f1f` | `#f2f2f2` | Row and ghost button hover wash |
| **Primary** | `--color-primary` | `#ededed` | `#0a0a0a` | Default solid button fill |
| **On Primary** | `--color-on-primary` | `#0a0a0a` | `#ffffff` | Text/icon inside primary button |
| **Accent** | `--color-accent` | `#d6a15c` | `#a34d0a` | **Primary action only** (max 1 per viewport region) |
| **Word Highlight** | `--color-word-highlight-bg` / `-border` | `rgba(214,161,92,0.14)` / `.48` | `rgba(163,77,10,0.09)` / `.42` | Functional exception: saved vocabulary in reading/subtitles |
| **Ink** | `--color-ink` | `#ededed` | `#0a0a0a` | Primary headings and foreground |
| **Body Text** | `--color-body` | `#a1a1a1` | `#525252` | Body sentences and descriptions |
| **Mute** | `--color-mute` | `#8f8f8f` | `#6b6b6b` | Meta, placeholders, captions (WCAG AA+) |
| **Hairline** | `--color-hairline` | `rgba(255,255,255,0.08)` | `rgba(0,0,0,0.08)` | 1px dividers, input & card rings |
| **Hairline Strong**| `--color-hairline-strong` | `rgba(255,255,255,0.16)` | `rgba(0,0,0,0.16)` | Hover borders, secondary buttons |
| **Success** | `--color-success` | `#5fb37e` | `#2f7a4b` | Status text/dots, mastered FSRS |
| **Danger** | `--color-danger` | `#ef6b62` | `#c2342c` | Errors, destructive actions |

### 2.2 Typography
- **Single UI Family**: Self-hosted `Geist` (`400 / 500 / 600` only) with system-ui fallback. Tight negative tracking on headings (`-0.035em` to `-0.01em`), `1.6` body line-height, `68ch` reading measure, sentence case everywhere.
- **Metrics & Timecodes**: Self-hosted `Geist Mono` (`400 / 500`) with `tabular-nums` for timestamps, counters, and FSRS intervals.
- **Transcription**: `--font-ipa` (Inter subset): Geist has no phonetic letters.
- **Role Scale**: Defined in `src/typography.css` and `DESIGN.md §3.2`.

### 2.3 Spacing Rhythm, Radii & Elevation
- **4px / 8px cadence**: `xs` (4px), `sm` (8px), `md` (12px), `lg` (16px), `xl` (24px), `xxl` (32px), `3xl` (48px), `4xl` (64px), `section` (96px).
- **Corner Radii**: `sm` (6px), `md` (8px — buttons/inputs/tabs), `lg` (12px — cards/modals/popovers), `xl` (16px — sheets/hero media), `full` (avatars/toggles/dots only — no pill buttons or chip rows).
- **3-Level Elevation**: Flat (default), `--shadow-ring` (1px hairline), `--shadow-overlay` (popovers/modals only).

---

## 3. Canonical Code UI Kit (`src/components/ui/index.ts`)
Compose screens from canonical primitives rather than reinventing controls in page CSS modules:
- **Foundation**: `Button`, `Card`, `Input`, `Textarea`, `Badge`, `PageHeader`, `EmptyState`, `Skeleton`, `Modal`, `ConfirmModal`, `TooltipLayer` (`data-tip`), hook `useDialog`.
- **Physics Motion**: `ToggleSwitch`, `ExpandCard`, `SwipeDeck`, `DynamicText`, `PaginationDots`, `SegmentedControl`, `CopyButton`, `LoadingToSuccessButton`, `AnimatedStatValue`, `StorageMeter`, `FileDropZone`, `StreamingText`, `FocusModeToggle`, `ReadAlongText`.
- **Design Scaling Skill**: Follow [`.agents/skills/substreamedu-design-scaling/SKILL.md`](file:///Users/test/Desktop/substreamedu-go/.agents/skills/substreamedu-design-scaling/SKILL.md) and [`DESIGN.md`](file:///Users/test/Desktop/substreamedu-go/DESIGN.md).

---

## 4. Strict Anti-Patterns & Legacy Debt Radar
1. **NO EMOJIS ANYWHERE IN THE UI**: Use `lucide-react` icons (`strokeWidth={1.75}`, 16px/20px).
2. **NO RAW HEX LITERALS**: Always use `var(--color-*)` or Tailwind semantic tokens (enforced on diff by `.harness/scripts/check-design-tokens.sh`).
3. **NO DECORATIVE GRADIENTS, GLOWS, GLASS CARDS, PILL CHIPS, OR HOVER LIFTS**: See `DESIGN.md §10`.
4. **LEGACY HEX DEBT RADAR (Phase 2/3 Specs)**: 2,054 legacy `#hex` literals remain in pre-redesign CSS modules (notably `VideoPlayerPopover.module.css`, `BooksCatalog.module.css`, `LessonStudioModal.module.css`, `DictionaryItemsPage.module.css`, `DictionaryPage.module.css`, `AdminDashboard.module.css`, `Flashcards.module.css`, `DashboardPage.module.css`). Every Phase 2/3 spec must sweep touched modules to semantic tokens.

# DESIGN.md: SubStreamEdu "Quiet Instrument"

> Status: **APPROVED (Phase 1 shipped).** This file is the canonical visual and interaction contract for
> `substreamedu-frontend/`, superseding the previous Pixzen warm-paper / Espresso brown palette.
>
> Synthesized from: emilkowalski/skills `apple-design` (motion, feedback, restraint) ·
> Leonxlnx/taste-skill `minimalist-ui` + `redesign-existing-projects` (anti-slop audit) ·
> VoltAgent/awesome-design-md **Apple / Vercel / Linear** (tokens, type, elevation) ·
> pbakaus/impeccable `critique` / `typeset` / `polish` (final pass and verification).

---

## 0. Thesis

SubStreamEdu is a **tool for reading and listening**, not a marketing poster. The content (subtitles, book text,
video, your vocabulary) supplies the visual interest. The UI's job is to stay out of the way.

1. **Type and space build the layout.** Boxes are the last resort.
2. **Monochrome by default.** Color only appears when it carries meaning: the primary action, status, or real content
   imagery.
3. **One level of containment.** A card never sits inside a card. A border never sits next to a fill that does the same job.
4. **Fast, physical, quiet.** Feedback starts on pointer-down, stays between 150 and 250 ms, and can be interrupted.
   Nothing loops for decoration.
5. **Simplicity, not minimalism** (Apple). Remove what is unnecessary. Never hide what the user needs.

---

## 1. Stack contract (how this maps to the code)

| Concern | Where it lives | Rule |
|---|---|---|
| Tokens | `substreamedu-frontend/src/styles/tokens.css` | **Only** place raw color values may exist. Semantic names (`--color-ink`, `--color-hairline`, …) are kept. Phase 1 changes their *values* so the ~33k lines of CSS Modules inherit the new look without rewrites. |
| Tailwind | `tailwind.config.js` | Utilities bind to the same CSS variables. Phase 1 removes decorative `float` / `spin-slow` / `marquee` animations. |
| Type utilities | `src/typography.css` | Rebuilt to the role scale in §3. The "Ollama" naming is dropped. |
| Primitives | `src/components/ui/` (`button.tsx`, `card.tsx`, `input.tsx`, `modal.tsx`, `SegmentedControl`, …) | Pages compose these. Pages never re-style them. |
| Page CSS | `*.module.css` | Only layout and grid. Colors, radii, shadows, and durations come from tokens. |
| Motion | CSS transitions for state changes, `framer-motion` springs for anything spatial or gesture-driven | See §7. `gsap` / `lenis` are not used on product surfaces. |
| Icons | `lucide-react` (already installed; changing it would touch the protected `package.json`) | One stroke width (`1.75`, set once in `index.css`; heavier only for checks up to 16px), sizes 16/20 only, color `currentColor`. |
| Guards | `.harness/scripts/check-design-tokens.sh` | Still applies: no raw hex, no emojis, no banned Tailwind palettes in `src/components/`. |

---

## 2. Color

### 2.1 Principles
- **True neutrals only.** Pure gray steps with no warm or cool tint. Never mix gray families.
- **Exactly one accent**, a muted ochre. It appears **only on primary actions**, at most once per viewport region.
- **Learning word highlights (functional exception):** Saved vocabulary inside transcripts, book text, and lessons must
  remain instantly scannable without blending into links. Use the dedicated quiet amber highlight tokens
  (`--color-word-highlight-bg` + 1px bottom border `--color-word-highlight-border`, hover `--color-word-highlight-hover-bg`)
  rather than neutral gray/black underlines.
- **Status colors are semantic, not decorative.** Use them for errors, success, and FSRS state. Prefer a small dot
  or text color over a filled block.
- **Content is the only color source.** Video thumbnails, real book covers, and avatars may be colorful. UI chrome may not.
- Banned: decorative gradients, glow shadows, colored section backgrounds, glassmorphism (see §5 for the one exception).

### 2.2 Light surface (default: every page except immersive media)

| Token | Value | Use |
|---|---|---|
| `--color-canvas` | `#ffffff` | Page background |
| `--color-surface` | `#ffffff` | Default component surface (same as canvas, so no "box") |
| `--color-surface-elevated` | `#fafafa` | Rare grouped regions, popovers, input wells |
| `--color-surface-soft` | `#f5f5f5` | Segmented-control track, skeletons, code/kbd |
| `--color-surface-hover` | `#f2f2f2` | Hover wash on rows, ghost buttons |
| `--color-ink` | `#0a0a0a` | Headings, primary text, primary button fill |
| `--color-body` | `#525252` | Body copy (7.8:1) |
| `--color-mute` | `#6b6b6b` | Meta, placeholders, captions (5.3:1 on white, 4.9:1 on `#f5f5f5`) |
| `--color-hairline` | `rgba(0,0,0,0.08)` | Dividers, input borders, card ring |
| `--color-hairline-strong` | `rgba(0,0,0,0.16)` | Hover borders, secondary button border |
| `--color-primary` / `--color-on-primary` | `#0a0a0a` / `#ffffff` | Default solid button |
| `--color-primary-hover` | `#262626` | |
| `--color-accent` / `--color-on-accent` | `#a34d0a` / `#ffffff` | **Primary action only** (5.8:1) |
| `--color-accent-soft` | `rgba(163,77,10,0.08)` | Accent hover wash (rare) |
| `--color-word-highlight-bg` / `-border` | `rgba(163,77,10,0.09)` / `rgba(163,77,10,0.42)` | Saved vocabulary highlight (functional exception) |
| `--color-focus-ring` | `#0a0a0a` | 2px focus outline |
| `--color-success` | `#2f7a4b` | Status text and dots (5.2:1) |
| `--color-danger` | `#c2342c` | Errors and destructive actions (5.5:1) |
| `--color-warning` | `#a34d0a` | Same as accent: only for real warnings |

### 2.3 Dark surface ("Cinema": the full-screen `/videos` player, `/books/:bookId` reader, embedded players)

| Token | Value |
|---|---|
| `--color-canvas` | `#0a0a0a` |
| `--color-surface` | `#0a0a0a` |
| `--color-surface-elevated` | `#171717` |
| `--color-surface-soft` | `#1a1a1a` |
| `--color-surface-hover` | `#1f1f1f` |
| `--color-ink` | `#ededed` |
| `--color-body` | `#a1a1a1` (7.7:1) |
| `--color-mute` | `#8f8f8f` (6.1:1 on canvas, 5.5:1 on elevated) |
| `--color-hairline` / `-strong` | `rgba(255,255,255,0.08)` / `rgba(255,255,255,0.16)` |
| `--color-primary` / `--color-on-primary` | `#ededed` / `#0a0a0a` |
| `--color-accent` / `--color-on-accent` | `#d6a15c` / `#0a0a0a` (8.6:1) |
| `--color-word-highlight-bg` / `-border` | `rgba(214,161,92,0.14)` / `rgba(214,161,92,0.48)` |
| `--color-success` / `--color-danger` | `#5fb37e` / `#ef6b62` |

On dark, add one weight step or `+0.01em` tracking to body text (impeccable: light-on-dark compensation).
Elevation on dark comes from a lighter surface, never a shadow.

### 2.4 Mapping rules
- `body.pixzen` / `[data-surface="pixzen"]` maps to the light values. `:root` / `[data-surface="espresso"]` maps to dark.
  The selectors stay so routing logic (`usePixzenTheme`) does not change.
- `--color-glass` is removed from general use (see §5).

---

## 3. Typography

### 3.1 Families
- **Sans:** `Geist` (self-hosted `woff2`, weights 400/500/600, Latin + Cyrillic), with fallbacks
  `-apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif`.
- **Mono:** `Geist Mono` (400/500) for timestamps, IPA, IDs, and keyboard hints. JetBrains Mono is retired.
- **Transcription:** `--font-ipa` (`Inter IPA`, 8 KB subset of Inter, OFL). Geist has no phonetic letters (ɪ ʃ θ ʒ ʌ), so they came
  from a system font in the middle of a word.
- One family does every job. No serif, no second display face. Weights 700, 300, and 100 are not used.
- **Token & Web Floor hygiene (Spec 114):** Legacy raw `#hex` literals in `src/components/**/*.css` are now **0**, and `text-transform: uppercase` is **0**. `.harness/scripts/check-design-tokens.sh` guards new diffs against raw `#hex`, banned AI Tailwind palettes, UI emojis, bare `outline: none` (`focus-removed`), and vague `"Oops"`/`"Something went wrong"` error copy.

### 3.2 Role scale (fixed; replaces the 132 distinct `font-size` values found in the code)

| Role | Size / line-height | Weight | Tracking | Use |
|---|---|---|---|---|
| `display` | 56 / 1.05 (`clamp(40px, 6vw, 56px)`) | 600 | -0.035em | Marketing hero only (`/`) |
| `title-1` | 32 / 1.15 | 600 | -0.025em | Page title (`PageHeader`) |
| `title-2` | 24 / 1.25 | 600 | -0.02em | Section heading |
| `title-3` | 18 / 1.35 | 600 | -0.01em | Item title (book, video, word) |
| `body-lg` | 18 / 1.6 | 400 | 0 | Lead paragraph (≤ 1 per page) |
| `body` | 16 / 1.6 | 400 | 0 | Default |
| `body-sm` | 14 / 1.5 | 400 | 0 | Secondary copy, table cells |
| `label` | 14 / 1.2 | 500 | 0 | Buttons, tabs, form labels, nav |
| `caption` | 13 / 1.4 | 400 | 0.005em | Meta, helper text |
| `mono` | 12 / 1.4 | 400 | 0 | Timestamps, IPA, counts (`tabular-nums`) |
| `reading` | 19 / 1.7, max 68ch | 400 | 0 | Book reader and transcript body |

### 3.3 Rules
- **Sentence case everywhere.** No `text-transform: uppercase` (178 occurrences today) on buttons, tabs, labels,
  or eyebrows. The only exceptions are naturally uppercase tokens (`A1`, `B2`, `CEFR`).
- No eyebrows by default. Where a section truly needs one, use `caption` in `--color-mute`, sentence case, no tracking.
- Hierarchy comes from **size + weight + color together**. Do not stack bold, uppercase, and a pill on the same label.
- `font-variant-numeric: tabular-nums` on every number that updates or lines up: stats, counters, timers, prices,
  FSRS intervals, word counts.
- `text-wrap: balance` on headings, `text-wrap: pretty` on paragraphs. Prose measure 45 to 75ch.
- Body floor is 16px on reading surfaces. 14px is allowed only for dense secondary UI.

---

## 4. Space and layout

### 4.1 Spacing scale (4px base, 8px rhythm)
`4 · 8 · 12 · 16 · 24 · 32 · 48 · 64 · 96`. Token names are kept: `--spacing-xs` 4, `sm` 8, `md` 12, `lg` 16, `xl` 24,
`xxl` 32. New: `--spacing-3xl` 48, `--spacing-4xl` 64, `--spacing-section` 96. `--spacing-xxs` (2px) is only for
optical nudges. No off-grid values (10, 14, 18, 20, 28…).

### 4.2 Containers
| Container | Max width | Used by |
|---|---|---|
| `--container-wide` | 1200px | Catalogs, dashboard, dictionary |
| `--container-text` | 720px | Lesson, settings, auth, subscribe forms |
| `--container-reading` | 68ch | Book reader, transcript |
Gutters: 24px desktop, 16px mobile. Breakpoints: 640 / 1024 / 1280.

### 4.3 Containment rules (the core anti-clutter law)
1. **Lists before cards.** Repeated data such as words, chapters, history, and admin rows goes in **rows** separated by a
   `1px` hairline (Linear). No per-item box.
2. **Media objects without frames.** Videos and books use the image (radius `lg`) with text **below**. No card fill,
   no border, no shadow. Hover changes the title color or image opacity, never lifts the object.
3. **Card only when it is a single interactive unit with no media**, such as a plan tier or an import option. Use
   either a hairline ring **or** a `surface-elevated` fill, never both, and never nested.
4. **Sections are separated by space** (64 to 96px), not by divider lines. A divider only separates rows *inside* a list.
5. **Page header:** `title-1` + one line of `body` in `--color-body` + actions right-aligned on the same baseline.
   No hairline under it, no stat chips beside it.
6. **One primary action per view.** Everything else is secondary, ghost, or a text link.
7. Max **3 metadata items** per object (e.g. `A1 · 8 min · 3 chapters` as one `caption` string, not three pills).

---

## 5. Shape, borders, elevation

**Radius scale** (replaces 49 distinct values):

| Token | Value | Use |
|---|---|---|
| `--rounded-sm` | 6px | Badges, kbd, small chips, checkbox |
| `--rounded-md` | 8px | Buttons, inputs, segmented control, menu items |
| `--rounded-lg` | 12px | Cards, media thumbnails, popovers, modals |
| `--rounded-xl` | 16px | Bottom sheet, hero media |
| `--rounded-full` | 9999px | **Only** avatars, toggles, status dots, progress tracks |

`--rounded-2xl` (24px) is retired and aliased to `xl`. **No pill-shaped buttons, tabs, or filter chips.**
Inner radius = outer radius − padding.

**Borders:** `1px solid var(--color-hairline)`. Strong hairline only on hover, focus-within, or a secondary button.

**Elevation:** three levels only (Vercel model).

| Level | Token | Value | Use |
|---|---|---|---|
| 0 | n/a | none | Default for everything |
| 1 | `--shadow-ring` | `0 0 0 1px var(--color-hairline)` | Card ring, segmented thumb |
| 2 | `--shadow-overlay` | `0 1px 2px rgba(0,0,0,0.04), 0 8px 24px -8px rgba(0,0,0,0.12)` | Popovers, menus, modals, word-translation popover |

**Translucency, the one justified exception:** the sticky header may use
`background: color-mix(in srgb, var(--color-canvas) 85%, transparent); backdrop-filter: blur(12px) saturate(180%)`
because content scrolls under it. Modal scrims are solid `rgba(0,0,0,0.4)` with no blur.
Honor `prefers-reduced-transparency` by making them solid.

**Z-index scale** (replaces 37 ad-hoc values up to `100000`):
`--z-base 0 · --z-raised 10 · --z-sticky 100 · --z-overlay 200 · --z-modal 300 · --z-popover 400 · --z-toast 500`.

---

## 6. Components (spec for `src/components/ui/`)

| Component | Spec |
|---|---|
| **Button** | Heights `sm` 32 / `md` 36 / `lg` 44 (44 on touch). Radius `md`. `label` type, sentence case, icon 16px, gap 8. Variants: `primary` (ink fill), `accent` (ochre fill, the single most important action), `secondary` (transparent + strong hairline), `ghost` (no border, hover wash), `link`, `destructive`. No hover translate. Disabled = 40% opacity with **readable** text, not a gray pill. |
| **Input / Textarea** | Height 36/40, radius `md`, hairline border, `surface` fill, placeholder `mute`. Focus: border `ink` + 2px focus outline offset 2px. Error: `danger` border + inline `caption` message below. Leading icon in `mute`, never brand-colored. |
| **SegmentedControl** | Track `surface-soft`, radius `md`, 32px. Thumb `canvas` + `--shadow-ring`, shared-layout spring (§7). Labels sentence case. |
| **Badge** | Radius `sm`, `caption` 500, `surface-soft` fill, `body` text. CEFR in `mono`. SRS state uses a 6px colored dot + neutral label, not a colored fill. |
| **Tabs / Filters** | Text tabs with a 2px ink underline for active state (Linear). No chip rows of pills. |
| **Card** | Variants collapse to `plain` (hairline ring) and `muted` (`surface-elevated` fill). `bento`, `elevated`, `interactive`-lift, and `dashed` are retired. |
| **Row** (new) | 48 to 56px min height, 16px horizontal padding, hairline bottom, hover `surface-hover`, whole row is the hit target. |
| **Modal** | Radius `lg`, `--shadow-overlay`, max 560px, 24px padding, title `title-3`. Enter: opacity 0→1 + scale .98→1, 200ms. Exit 150ms. Solid scrim. Every `role="dialog"` with `aria-modal` uses `useDialog`: focus moves in, stays in and returns, Escape closes the upper window. Prefer inline or slide-over for simple tasks. |
| **Hint** (`TooltipLayer`) | `data-tip="text"` on the element, never `title`. Ink box, 13px, 8px from the control. 500 ms for the mouse, at once for Tab and along a row, never by touch. |
| **Header** | 56px, logo left, text nav (`label`, `mute` → `ink` active with no pill), actions right. Hairline appears only after scroll. |
| **Word popover** (`TranslationPopover`) | A solid bar at the word that rolls to the translation, a cube that saves, and a sheet with the details (§12). Never scrolls, never covers the word. |
| **Empty / Loading / Error** | Skeletons mirror the final layout. Empty state = one sentence + one action, no illustration by default. Errors are specific and active-voice ("Couldn't load subtitles. Retry."). |
| **Floating buttons** | None. The Telegram entry moves into the header menu or footer. |

---

## 7. Motion

**Tokens**
```css
--duration-press: 100ms;   /* :active scale */
--duration-fast: 150ms;    /* hover, color, border, opacity */
--duration-base: 200ms;    /* small enters: popover, tooltip, dropdown */
--duration-slow: 250ms;    /* modal, sheet, page-level; hard ceiling */
--ease-out: cubic-bezier(0.23, 1, 0.32, 1);   /* enters, state changes */
--ease-in: cubic-bezier(0.4, 0, 1, 1);        /* exits (≈ 0.75 × enter duration) */
```

**Springs (framer-motion)**
```ts
export const spring = { type: 'spring', bounce: 0, duration: 0.25 } as const;      // default: no overshoot
export const springFlick = { type: 'spring', bounce: 0.15, duration: 0.3 } as const; // only after a flick (SwipeDeck)
```

**Rules**
- Feedback on **pointer-down**: `:active { transform: scale(0.98) }` over `--duration-press`.
- Animate only `transform` and `opacity` (and color/border for hover).
- Anything spatial or gesture-driven (SwipeDeck, bottom sheet, segmented thumb, PageFlip) uses springs that start
  from the current value, inherit release velocity, and can be interrupted. Never lock input during a transition.
- Popovers and menus scale from their trigger and exit along the same path they entered.
- **Banned:** hover lifts (`translateY(-n)`, currently 102 instances), infinite decorative loops (53 today: float,
  marquee, pulse, shimmer on non-loading elements), scroll-triggered stagger on product pages, bounce on non-gesture UI,
  durations above 250ms for UI state.
- Allowed loops: loading spinners, skeleton shimmer, live playback indicators.
- `prefers-reduced-motion: reduce`: replace movement with 150ms opacity cross-fades, remove scale and springs.

---

## 8. Interaction states (every interactive element, no exceptions)

| State | Treatment |
|---|---|
| Hover | Background wash (`surface-hover`) **or** color shift to `ink`. Never both plus a border change. `@media (hover: hover)` only. |
| Focus-visible | `outline: 2px solid var(--color-focus-ring); outline-offset: 2px;` The same ring everywhere. No glow. |
| Active | `scale(0.98)` and the hover state, 100ms. |
| Disabled | `opacity: 0.4; cursor: not-allowed`. Keep the layout, keep a label that explains why if not obvious. |
| Loading | Keep the button width, swap the label for spinner + verb ("Saving…"), block re-submit. |
| Selected / current | `ink` text + weight 500 + 2px indicator (tab underline / nav). Not a filled pill. |
| Touch | Hit targets ≥ 44×44 on `max-width: 640px`. |

---

## 9. Content and copy
- Sentence case for every heading, button, and tab. No exclamation marks. No "Oops".
- Real domain language: FSRS, CEFR, transcript, active recall, review queue. Banned clichés: Elevate, Seamless, Unleash,
  Next-gen, Game-changer, Supercharge, Magic.
- One idea per sentence in UI copy. Labels name the content ("Review queue"), not the action category ("Home").
- Numbers are specific and tabular. No fake round marketing figures.

---

## 10. Anti-slop ban list (reject in review)
Purple/blue AI gradients · gradient text · glow or colored shadows · glass cards · pill buttons and pill chip rows ·
uppercase wide-tracked labels · cards inside cards · fill + border + shadow on one box · 3 equal feature cards as the default
section · floating ghost words behind headlines · decorative infinite animations · hover lifts · emoji in UI ·
brand-colored icons in inputs · stat chips next to page titles · more than one accent · arbitrary radii/z-index ·
`height: 100vh` (use `100dvh`) · placeholder or cliché copy.

---

## 11. Final pass checklist (impeccable `critique` → `typeset` → `polish`)

Run per page at **1440×900** and **390×844** (`CAPTURE_SCREENSHOTS=true node .harness/e2e/browser-smoke.mjs`).

**Critique (hierarchy and load)**
- [ ] Within 3 seconds you can tell where you are, what the primary action is, and how to get back.
- [ ] ≤ 1 primary and ≤ 1 accent action visible per viewport. ≤ 7 competing elements in any decision group.
- [ ] No nested containment. Every border and fill has a job.

**Typeset**
- [ ] Every text node maps to a role in §3.2. No stray sizes.
- [ ] Headings tight and balanced. Body 45 to 75ch, `pretty` wrap. Numbers tabular.
- [ ] Cyrillic and Latin both render in Geist without fallback reflow.

**Polish**
- [ ] Spacing on the 4/8 grid. Optical alignment of icon + label (1px nudges allowed).
- [ ] Hover, focus-visible, active, disabled, loading, empty, and error states exist and match §8.
- [ ] Contrast: text ≥ 4.5:1, UI boundaries ≥ 3:1, in both surfaces and `prefers-contrast: more`.
- [ ] Motion ≤ 250ms, interruptible, reduced-motion path verified.
- [ ] Zoom 200% and long or localized strings (uk/ru/en) don't break layout.
- [ ] `./verify.sh` green. `check-design-tokens.sh` shows zero drift.

---

## 12. Exception: the scenes (`/`, `/login`, `/dashboard`, `/learning`, `/dictionary` and its collections, `/videos`, `/songs`, `/text-paste`, `/groups` and one class, `/teacher`, `/lesson/:shareToken`, `/profile`, `/telegramBot`, `/tt`, 404, `/admin`, `/ui-kit`, `/books`, `/subtitles`, `/subscribe`)

Approved by the owner on 2026-12-25 (Spec 195). The homepage is the one marketing surface, so §2 (monochrome, no colored
sections), §3 (Geist only) and §7 (250 ms ceiling, no loops) do not apply **inside `HomeScene`**:

- Colored rooms come only from `--scene-*` tokens; the ink over them is `--home-ink`. Section headings of `/` use Sofia Sans.
- The demo may loop because it shows the product gesture. It needs a visible pause button, stays still under
  `prefers-reduced-motion`, and draws nothing while off screen or unchanged.
- `/login` (Spec 196) uses the same rules through `PhraseStage`: the `login` and `open` rooms, square controls in `--home-ink`,
  no loops. Motion there always answers the visitor: a digit, a wrong code, a successful sign-in.
- `/dashboard` (Spec 197) stands in the `open` room, where the doors of `/login` lead. The first screen keeps one primary action;
  the sculpture shows the learner's own phrases and moves only when asked. Below it every material keeps the room color it has on `/`.
- `/learning` and `/review-demo` (Spec 198): every phrase stands in its own room and turns to its answer. Motion only follows an
  answer: a door for «Remember», dust for «Again». Reading and writing happens in a room without a sculpture (`PlainRoom`).
  A sentence of one's own (Spec 215): the words are bars that roll to their meaning and turn green when used, the sentence is a sheet of paper.
  After a session (Spec 216): a gap in a sentence is a bar in the line that turns to the right word; in the dialogue the other side speaks from a yellow sheet.
  The buttons are the bar at the bottom of the window.
- `/dictionary` and `/dictionary-demo` (Spec 199): every saved word is a building of one city in the `city` room, English on two
  walls and the translation on the other two. The chosen word is the only gold one. It moves only when searched, turned or pressed.
- `/dictionary/resources/:name` (Spec 200): a collection is a wall of four-sided bars in the room of its format, English on one side
  and the meaning on the next. It is CSS 3D over plain text, scrolled by the page itself. A bar rolls only when pressed or turned.
- `/videos` before a video is opened (Spec 201): the source chooses the room (`video` for YouTube, `film` for a file and Google Drive),
  every video is a solid screen and its subtitle is a bar that rolls to the translation. CSS 3D without WebGL. In the player (Spec 202) the light is
  out while the video plays and comes on when it is stopped; nothing is ever drawn over the video. Full screen keeps §2.3.
- `/songs` (Spec 203): an equalizer in the `song` room, every key is a song. It rises like a wave under the hand; the wave repeats only while a
  search runs. The chosen song stands beside its words as a solid screen. CSS 3D without WebGL.
  While it plays the sung line keeps the full ink and the others step back (Spec 241); sizes never change.
- `/groups` (Spec 206): a class is a bench in the `class` room, its name is on the front and its members stand on it, the yellow one is the visitor.
  A new class is written on its bench while the form is filled in. CSS 3D without WebGL.
- `/groups/:groupId` (Spec 207): the people of the class stand on their bench before a solid whiteboard, as in a class photo; the pressed one is
  written on the bench. Homework is a bench for those who did it, the words are bricks and the yellow ones are the visitor's own.
- `/teacher` and `/lessons` (Spec 209): a lesson is a solid book in the `lesson` room, as thick as the material in it; an orange one is assigned.
  The pressed book stands up and its cover carries the actions. Assigning and results happen among the benches of the `class` room.
- `/lesson/:shareToken` (Spec 210): the same book taken apart, one layer for every part of the lesson. A layer fills with orange as it is answered.
  Whatever can be pressed or filled in is a solid too. Print is plain black on white.
- `/text-paste` and `/texts-demo` (Spec 211): a typewriter in the `memory` room. The visitor's text is on its paper, the keys are the levels and print a new
  one, words of the dictionary are printed in red. While a text is read the machine waits at the lower edge. CSS 3D without WebGL.
- `/profile` (Spec 208): the visitor is the yellow figure of the classes on a bench with their own name; saved words and translations are solids beside
  it. The name and the photo change on the bench while they are edited. `/telegramBot`: the reminder is a clock of cubes, a changed digit rolls.
  404 is a phrase that turns to its meaning. The loading screen has the color of the page that is coming (`routes/pageRooms.ts`).
- `/admin` (Spec 213): the way from a visit to a saved word is four benches in the `memory` room; ten figures are all visitors, and each bench keeps
  those who came that far. `/ui-kit` stands in any room that is chosen on it; the quiet parts of `components/ui` lie below, outside the room.
- `/books` (Spec 214): volumes on a shelf in the `book` room, the chosen one turns its cover. An open book is a solid too, its page stays quiet: Geist
  on paper, nothing scrolls inside. `/subtitles`: files are the sides of a drum in the `city` room, an open one is a long slab with its lines.
  `/subscribe`: blocks in the `open` room, a month of Premium is one of them. The panel beside these scenes is `shared/RoomPage.module.css`.
- A CSS solid (`preserve-3d`) never gets `opacity`, `filter` or `overflow`, animated or not: they make it flat and its sides snap in.
- The translation popover (Spec 204) is a solid on every page where words are translated: a bar at the word rocks while it waits and rolls to the
  translation, the cube beside it rolls to «Saved». Its sheet shows whole parts only and turns pages instead of scrolling. In `/songs` it takes
  the colors of the `song` room.
- A window (`Modal`, Spec 212) is a solid on every page: a bar that opens into its sheet. Its front and sides take the `tone` of a room,
  red (`danger`) is only for what cannot be undone. The sheet itself makes corners square, lines ink and the type Sofia Sans.
- Nothing of this may be used on other product pages, except the translation popover and the windows.

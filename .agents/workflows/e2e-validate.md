---
description: End-to-End & Chrome DevTools UI Validation SOP for verifying live full-stack user journeys before declaring completion.
argument-hint: "[route-or-flow]"
---

Run a live **End-to-End & Browser Validation Loop** whenever a task modifies user-facing flows, layouts, CSS tokens, player interactions, authentication, or cross-service API wiring. Passing unit tests alone is NOT sufficient for UI or integration sign-off.

## 1. Pre-Flight Runtime Check

1. Confirm the local stack is running and healthy:
   ```bash
   ./local.sh diag
   ```
   If containers are stopped, start them with `./local.sh up`.
2. Run deterministic full-stack HTTP & security invariants:
   ```bash
   ./local.sh smoke
   ```
   (Executes `.harness/scripts/e2e-smoke.sh` against `.harness/e2e-invariants.json`.)

## 2. Browser / Chrome DevTools Validation Loop

Use the `browser` subagent (or Chrome DevTools) to verify the changed flow on `http://localhost` (or `http://localhost:3000`):

1. **Zero Console & Network Errors**:
   - Inspect DevTools Console: zero uncaught exceptions, zero React hydration/render warnings introduced by the diff.
   - Inspect Network tab: zero unexpected `4xx`/`5xx` responses, zero broken images/fonts/assets (`naturalWidth === 0`).
2. **Visual & Layout Integrity**:
   - Check desktop (`1440x900`) and mobile (`390x844`) viewports.
   - Verify no fixed-navbar clipping, no horizontal overflow (`scrollWidth <= clientWidth`), and no clipped modal/popover actions.
   - Verify Warm Cinematic Espresso / Pixzen typography (`e-Ukraine` + `JetBrains Mono`) and absence of placeholder data.
3. **Interactive Core Journey Verification** (run affected flows):
   - **Landing (`/`)**: Hero renders, Demo player interactive controls work without lag.
   - **Video Player (`/videos`)**: Subtitles load/sync, clicking a word opens `TranslationPopover` with visible `Save` action, toggles (`Blur`, `Delay`, `2x Gap`, `Auto-Pause`, `Loop`) respond cleanly.
   - **Dictionary (`/dictionary`)**: Search/filter tabs work, editing a word persists across reload, jump-to-timestamp links navigate cleanly.
   - **Learning SRS (`/learning`)**: Card reveal (`ExpandCard`), swipe/button rating (`SwipeDeck`), and session filters update counts consistently.
   - **Books (`/books`)**: Catalog loads without header clipping, chapter reader highlights/translates words on single click.

## 3. Clean Exit Criteria

- `./local.sh smoke` exits `0` with all invariants green.
- Zero console errors, zero broken network/asset requests, and visual check confirmed on desktop + mobile for all touched routes.
- Record verified positive + negative E2E checks as **units of value** in the final task report.

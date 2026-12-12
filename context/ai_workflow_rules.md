# SubStreamEdu: Engineering Standards & Guardrails Reference

> [!NOTE]
> **Canonical Entrypoint**: Primary map, invariants, and CLI levers live in [`AGENTS.md`](file:///Users/test/Desktop/substreamedu-go/AGENTS.md). Load this document on demand for engineering conventions, security review rules, and model-tier guidance.

---

## 1. Environment-First Philosophy (Freehand Principle)

- **Hard boundaries belong in the environment, not prose**: Destructive git/DB protection and secret blocking are enforced by `.harness/scripts/devin-pre-exec.sh`; config/harness immutability by `.harness/scripts/check-protected-files.sh`; token drift by `.harness/scripts/check-design-tokens.sh`; hygiene & budgets by `.harness/scripts/check-harness-hygiene.sh`; DoD verification by `./verify.sh`.
- **Model-Tier Guidance**:
  - **Frontier models**: Rely on concise domain invariants + fast ground-truth verification loops (`./verify.sh`, `./local.sh diag`, `./local.sh smoke`, `./local.sh e2e`). Avoid unnecessary ceremony turns.
  - **Lower-tier / fast models**: Explicitly load step-by-step skill workflows (`spec-writer`, `fast-fix`, `tdd`, `diagnosing-bugs`) where structured checklists measurably improve reliability.

---

## 2. Task Modes & Risk-Tiered Verification

### Ship vs. Scout
- **Ship Tasks**: Deliver production code, migrations, or UI changes. Verify via `./verify.sh` on the final `HEAD` and record a concise ADR in `context/progress_tracker.md` (keep tracker `<= 8 KiB` / `<= 180` lines; archive older ADRs to `context/archive/progress_tracker_history.md`).
- **Scout Tasks**: Research, bug reproduction, architecture discovery, or security audit. **Strictly read-only** on project source files; deliver findings as a structured report with exact `path:line` evidence.

### Fast-Path vs. Spec (`check-spec-scope.sh`)
- **Fast-Path**: Single-concern changes with **`<= 250` non-test LOC** (`*_test.go`, `*.test.ts(x)`, `*.spec.ts(x)` excluded from the cap) and zero changes to API/event contracts, DB schemas, or dependencies. Reproduce with a failing RED test -> minimal GREEN fix -> `./verify.sh`.
- **Spec-Backed Ship Task**: Required for `> 250` non-test LOC, contract/schema/dependency changes, or multi-service features. Draft a concise spec in `context/feature_specs/<N>_<slug>.md` with `## Allowed files` and Design It Twice (2–3 concrete options) for non-trivial architecture.

### Feedback Loop & Risk-Tiered Rigor
- **Bug Diagnosis**: Build a 1-command deterministic reproduction (RED test or `./local.sh diag` capture) before patching; keep the regression test in the suite.
- **High-Risk Changes** (auth/IAM, quotas/billing, FSRS scheduling math, SQL migrations, cross-service contracts): If a failing RED test was not observed *before* the fix, perform a **Mutation Check** (temporarily break the fix -> confirm RED -> restore -> confirm GREEN); run an isolated fresh-context review via `.agents/workflows/review-loop.md`.
- **UI & Integration Flows**: Unit tests alone do not prove UI/integration health. Run `./local.sh smoke` and `./local.sh e2e` (or `.agents/workflows/e2e-validate.md`) for user-facing changes.

---

## 3. Architecture & Code Quality Standards

### Deep Modules & Domain Integrity
- **Deep Modules**: Prefer cohesive modules with minimal, clean interfaces over shallow pass-through wrappers or artificial file splitting. Decompose by responsibility and readability rather than arbitrary line-count quotas.
- **Domain Validation**: Enforce business invariants in domain entities/constructors (`NewCard`, `NewUser`, `NewLesson`) — HTTP handlers validate request shape only. Derive computed properties (`IsLeech`, `IsDue`) via methods instead of redundant DB columns.
- **Stateless Backend**: No cross-request in-memory application state in Go globals/maps; persist shared state in PostgreSQL or Redis. Bound every goroutine with `context.Context` or a structured worker pool.

### Frontend Humble Object, Async States & Accessibility
- **Humble Object**: Keep `.tsx` components focused on rendering and UI state wiring; keep pure logic/validation/mapping in `use*.ts` or `*.logic.ts` and HTTP calls in `*Service.ts`.
- **Async Action Controls**: Controls triggering network/async mutations expose pending/loading state and prevent double-submit (unless explicitly designed as optimistic UI or fire-and-forget).
- **Accessibility Baseline**: Native interactive elements (`<button>`, `<a href>`, `<input>`), accessible names for form controls (`<label htmlFor>` / `aria-label`), keyboard focus equivalents, `aria-expanded` on disclosure triggers, `aria-hidden="true"` on decorative icons, and `role="dialog"` + `aria-modal="true"` + `window` `Escape` dismissal on modals.
- **No Hardcoded Placeholder Data**: Never ship wireframe literals (`user@example.com`, `John Doe`, fake timestamps/counters) in production JSX/services.
- **UI Fidelity**: Do not silently drop interactive controls from an approved design; record deliberate omissions in `context/progress_tracker.md`.

---

## 4. Security & Separation of Duties

- **Report-Only Security Audits**: Security reviews never mutate production or test code in the same pass. Report exact `file:line`, severity, exploit path, and recommended remediation diff; apply fixes in a separate verified Ship pass.
- **Zero-Trust Auth**: Every state-modifying backend handler extracts `userId` strictly from verified JWT middleware (`c.Get("userId")`), never from query params or user-supplied headers.

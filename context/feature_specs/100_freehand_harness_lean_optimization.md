# Spec 100: Freehand-Aligned Lean Harness, Context Budget & Fast Feedback Loop

- **Status**: Completed
- **Date**: 2026-12-04
- **Owner**: Human-approved harness optimization (`ALLOW_PROTECTED_CHANGES=true`)
- **Reference**: arXiv:2612.02442 (*Freehand: The Bitter Lesson Comes to Agent Harnesses*)

---

## 1. Context & Problem Statement

Auditing SubStreamEdu's repository harness against arXiv:2612.02442 (*Freehand*) revealed an architectural split:

- **Strong (keep & sharpen)**: Deterministic environment boundaries and objective verifiers (`verify.sh`, `devin-pre-exec.sh`, `check-protected-files.sh`, `check-design-tokens.sh`, `e2e-smoke.sh`, `browser-smoke.mjs`, `test-harness.sh`). These match Freehand's core principle that safety boundaries and verification belong in the execution environment, not in prose.
- **Bottlenecks ("cage" overhead for frontier models)**:
  1. **~15K-token Pre-Flight tax**: `AGENTS.md` (10.9 KB) mandates reading `project_overview.md` (6.4 KB), `architecture.md` (6.5 KB), and `progress_tracker.md` (24.3 KB!) on *every* task, plus 30 project skills injecting ~2.9K tokens of frontmatter every turn.
  2. **Byte-bloat loophole in `check-harness-hygiene.sh`**: `progress_tracker.md` passes the `<= 180 lines` gate at 107 lines while weighing **24.3 KB (~6K tokens)** due to long single-line paragraphs.
  3. **15 overlapping generic UI/copy skills** in `.agents/skills/` (including 3.3 MB `impeccable` and 204 KB `motion`) competing with SubStreamEdu's canonical `substreamedu-design-scaling` skill and global skills.
  4. **Prescriptive prose rituals in `AGENTS.md` and `context/ai_workflow_rules.md`**: prose duplication of mechanically enforced hooks, rigid line-count limits (200/250/300 lines) conflicting with Deep Modules, artificial *"STOP and confirm with the user"* halts (Rule 11), and unconditional mutation/5-round review rituals regardless of task risk.
  5. **Coarse-grained Fast-Path & Go verification**: `check-spec-scope.sh` caps Fast-Path at 100 total LOC including tests (penalizing regression tests), and `verify.sh` runs `golangci-lint` + `go test -race` across **all 5 Go services** even when only 1 service was touched.

---

## 2. Design It Twice (Architectural Options)

- **Option A — Radical Minimalism (delete `.harness/` gates and `context/` docs, keep a 200-word `AGENTS.md`)**:
  - *Pros*: Lowest possible token footprint.
  - *Cons*: Loses deterministic anti-tamper, design-token anti-drift, and domain invariants that cannot be inferred from single-task prompts in a 99-feature multi-service repo; also hurts lower-tier models (Freehand Table 7 shows −5.1 to −6.7 pp regression when crutches are removed for weaker models).
- **Option B — Environment-First Lean Harness (Selected)**:
  - *Pros*: Preserves 100% of deterministic environment verifiers and safety hooks while cutting upfront prompt/context overhead by >60%, tightening byte-level anti-entropy guards, pruning overlapping UI skills, making `verify.sh` per-service fast, and shifting procedural rules from rigid prose to risk-tiered guidance (with optional skill crutches for lower-tier models).
  - *Cons*: Requires updating `test-harness.sh` mutation checks and synchronizing `skills-lock.json` + `.agents/workflows/`.

**Selection**: Option B — directly applies Freehand's environment-vs-prompt separation without sacrificing multi-service production invariants or lower-tier model fallback.

---

## 3. Requirements & Architecture

1. **Compress `AGENTS.md` (10.9 KB -> <= 6 KiB)** & switch Pre-Flight to **on-demand**:
   - Keep only repo component map, exact CLI levers (`./verify.sh`, `./local.sh`, `make harness-test`), non-negotiable domain invariants, risk-tiered workflow guidance, on-demand doc pointers, and the `<!-- autopilot:start -->` block.
   - Tighten `MAX_AGENTS_BYTES` in `.harness/scripts/check-harness-hygiene.sh` from `12288` to `6144` (6 KiB).
2. **Close the `progress_tracker.md` byte-bloat loophole**:
   - Archive Specs 90–96 (ADR-166..ADR-172) into `context/archive/progress_tracker_history.md` and keep Specs 97–100 concise (total `<= 8 KiB`).
   - Add `MAX_TRACKER_BYTES="${MAX_TRACKER_BYTES:-8192}"` check in `.harness/scripts/check-harness-hygiene.sh` + mutation test in `test-harness.sh`.
3. **De-prescribe `context/ai_workflow_rules.md`**:
   - Remove prose duplicating `.harness/scripts/devin-pre-exec.sh` and `check-protected-files.sh`, remove rigid prose line-count caps (Rule 13/17) and artificial Rule 11 halt triggers, align Fast-Path (`<= 250` non-test LOC), make Mutation Check and `/review-loop` risk-tiered, and add explicit frontier vs. lower-tier model guidance.
4. **Prune 15 overlapping generic UI/copy skills & sync workflows/lockfile**:
   - Remove from `.agents/skills/`: `impeccable`, `motion`, `better-interface`, `better-accessibility`, `better-colors`, `better-layout`, `better-typography`, `better-ui`, `better-writing`, `animate`, `emil-design-eng`, `landing-page-design`, `perception-laws`, `visual-critique`, `stop-slop`.
   - Remove their 6 companion workflows from `.agents/workflows/`: `animate.md`, `better-layout.md`, `emil-design-eng.md`, `landing-page-design.md`, `perception-laws.md`, `visual-critique.md`.
   - Sync `skills-lock.json` (`autopilot`, `vercel-react-best-practices` only) and update `fast-fix/SKILL.md` & `spec-writer/SKILL.md` for the `<= 250` non-test LOC Fast-Path threshold.
5. **Smart Fast-Path in `.harness/scripts/check-spec-scope.sh`**:
   - Default `FAST_PATH_MAX_LOC="${FAST_PATH_MAX_LOC:-250}"`.
   - Exclude test files (`*_test.go`, `*.test.ts`, `*.test.tsx`, `*.spec.ts`, `*.spec.tsx`) from Fast-Path LOC counting so regression tests never trigger unnecessary spec ceremony.
6. **Per-Service Go Execution in `verify.sh`**:
   - Detect exact touched Go services from `ALL_MODS` and run `golangci-lint` + `go test -race` only on touched services; fall back to all 5 services on `FULL_VERIFY=true`, empty `ALL_MODS`, or shared root/harness changes.
7. **Deterministic Self-Tests & Mutation Checks (`.harness/scripts/test-harness.sh`)**:
   - Update hygiene mutation checks for 6 KiB `AGENTS.md` + new 8 KiB `progress_tracker.md` byte-bloat mutation check.
   - Update Fast-Path checks for `<= 250` production LOC, test-file exclusion (`150 prod + 300 test LOC` passes), and `> 250` production LOC failure.
   - Add per-service `verify.sh` scoping check.

---

## Allowed files

- `context/feature_specs/100_freehand_harness_lean_optimization.md`
- `AGENTS.md`
- `context/ai_workflow_rules.md`
- `context/progress_tracker.md`
- `context/archive/progress_tracker_history.md`
- `skills-lock.json`
- `verify.sh`
- `.harness/scripts/check-harness-hygiene.sh`
- `.harness/scripts/check-spec-scope.sh`
- `.harness/scripts/test-harness.sh`
- `.agents/skills/**`
- `.agents/workflows/**`

---

## 4. Acceptance Criteria

1. `AGENTS.md` is `<= 6144` bytes (6 KiB) with zero broken local paths and zero mandatory upfront reading of `progress_tracker.md`.
2. `context/progress_tracker.md` is `<= 8192` bytes (8 KiB) and `<= 180` lines; archived ADRs preserved intact in `context/archive/progress_tracker_history.md`.
3. `.agents/skills/` contains 15 focused skills (down from 30, zero overlapping generic UI bloat), `.agents/workflows/` has zero dangling references, and `skills-lock.json` has zero orphan entries.
4. `.harness/scripts/check-harness-hygiene.sh` enforces both line cap (`<= 180`) and byte cap (`<= 8192`) on `progress_tracker.md`, plus `<= 6144` bytes on `AGENTS.md`.
5. `.harness/scripts/check-spec-scope.sh` enforces `<= 250` non-test LOC for Fast-Path while excluding `*_test.go` / `*.test.ts(x)` / `*.spec.ts(x)`.
6. `verify.sh` scopes Go lint and `go test -race` to only touched Go services unless `FULL_VERIFY=true` or shared/harness files are touched.
7. `make harness-test` passes 100% including all new mutation checks, and `ALLOW_PROTECTED_CHANGES=true ./verify.sh` passes cleanly.

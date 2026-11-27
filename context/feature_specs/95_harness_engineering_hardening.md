# Spec 95: Harness Engineering Hardening, Anti-Entropy & E2E/Observability Loops

- **Status**: Completed
- **Owner**: AI Systems & Platform Engineering
- **Related ADR**: ADR-171
- **References**: `walkinglabs.github.io/learn-harness-engineering`, Spec 54, Spec 75, Spec 94

---

## 1. Context & Problem Statement

An audit of the `substreamedu-go` AI harness against production Harness Engineering principles (5 subsystems: Instructions, Tools, Environment, State, Feedback/Observability) identified 6 concrete defects and entropy regressions:

1. **Context Entropy Relapse**: `context/progress_tracker.md` regrew to 468 lines (102 KB) despite Spec 54's <=100-line target, and `AGENTS.md` grew to 13 KB with overlapping SDD and Autopilot rules.
2. **Conflicting Sources of Truth**: `context/ai_workflow_rules.md` contradicts `AGENTS.md` (mandating bulk 6-file ingestion instead of Progressive Disclosure), `.autopilot/PROGRESS.md` duplicates spec/fast-fix logging with out-of-order entries, and `.agents/workflows/review-diff.md` mixes `[critical/high/medium]` + `File.java` with `blocker/must-fix/minor`.
3. **Stale PreToolUse Hook**: `.harness/scripts/devin-pre-exec.sh` guards Java/Python filenames (`build.gradle`, `pom.xml`, `pyproject.toml`, `checkstyle.xml`, `ruff.toml`) instead of Go/TypeScript/Harness files, and is wired only in `.devin/hooks.v1.json` (not Claude Code or local Git hooks).
4. **CI / Local Guardrail Drift**: `.github/workflows/ci.yml` never runs harness checks or `golangci-lint`, while obsolete duplicate workflows (`ci-go.yml` on Go 1.22 with `continue-on-error: true`, and `ci-frontend.yml` with `CI: false`) remain active.
5. **Missing E2E Verification Loop**: Only unit tests and linters run; there is no machine-readable E2E invariants manifest, no automated full-stack smoke script, and no Browser/DevTools validation SOP.
6. **Disconnected Runtime Observability**: Prometheus/Grafana/Loki/Jaeger and Docker healthchecks exist in `docker-compose.yml` / `local.sh`, but agents have no single-command diagnostic snapshot (`./local.sh diag`) to inspect live runtime state during bug diagnosis.

---

## 2. Requirements & Architecture

1. **Memory Rotation & Automated Hygiene Guard (`.harness/scripts/check-harness-hygiene.sh`)**:
   - Archive Specs 51–88 (ADR-121 through ADR-164) from `context/progress_tracker.md` into `context/archive/progress_tracker_history.md`, keeping `context/progress_tracker.md` lean (<=180 lines).
   - Add `.harness/scripts/check-harness-hygiene.sh` enforcing:
     - `AGENTS.md` <= 12 KiB
     - `context/progress_tracker.md` <= 180 lines
     - `CLAUDE.md` points to `@AGENTS.md`
     - Zero broken local repository links in `AGENTS.md`
     - Valid `bash -n` syntax on `verify.sh`, `local.sh`, and `.harness/scripts/*.sh`
     - Valid JSON in `.harness/e2e-invariants.json`, `.devin/hooks.v1.json`, and `.claude/settings.json`
     - Zero stale Java/Python filenames in `.harness/scripts/devin-pre-exec.sh`
   - Run `check-harness-hygiene.sh` inside both `verify.sh` and `.github/workflows/ci.yml`.
2. **Single Source of Truth (`AGENTS.md`, `context/ai_workflow_rules.md`, `.autopilot/PROGRESS.md`, `.agents/workflows/review-diff.md`)**:
   - Compress `AGENTS.md` to a crisp directory map (< 10 KiB) uniting SDD + Autopilot without contradictions, referencing `./local.sh diag`, `./local.sh smoke`, and `.agents/workflows/e2e-validate.md`.
   - Designate `context/progress_tracker.md` as the single canonical task/ADR log and `.autopilot/PROGRESS.md` strictly for standing agreements (`Договорились`) and Autopilot run handoffs.
   - Align `context/ai_workflow_rules.md` with Progressive Disclosure (engineering standards reference, no contradictory bulk-read rule).
   - Unify `.agents/workflows/review-diff.md` severity (`blocker`/`must-fix`/`minor`) and Go/TS file examples.
3. **Hardened Harness Scripts & Cross-Client Hooks**:
   - Fix `.harness/scripts/devin-pre-exec.sh` to guard actual SubStreamEdu protected files (`go.mod`, `go.sum`, `go.work`, `.golangci.yml`, `package.json`, `package-lock.json`, `tsconfig.json`, `.eslintrc.json`, `.harness/`, `.devin/hooks.v1.json`, `.claude/settings.json`, `verify.sh`, `Makefile`, `.github/workflows/ci.yml`).
   - Add `.claude/settings.json` wiring `PreToolUse` (`Bash`) to `.harness/scripts/devin-pre-exec.sh`.
   - Add `.harness/scripts/install-git-hooks.sh` to install a fast local `.git/hooks/pre-commit` running anti-tamper + harness hygiene checks.
   - Fix `.harness/scripts/check-spec-scope.sh` to reference `context/feature_specs/`, support `SPEC_FILE` override, and cleanly select the latest active spec (`sort -V | tail -1`) or union multiple active specs in a dirty tree.
   - Protect `.claude/settings.json` and `.github/workflows/ci.yml` in `.harness/protected-files`.
4. **Unified Strict CI (`.github/workflows/ci.yml`)**:
   - Remove obsolete duplicate workflows `.github/workflows/ci-go.yml` and `.github/workflows/ci-frontend.yml`.
   - Add `harness-guardrails` job (hygiene + PR anti-tamper & spec-scope checks).
   - Add diff-scoped `golangci-lint` (`--new-from-rev`) to the `lint` job without `continue-on-error: true`.
   - Make `ci-gate` strictly gate on `changes`, `harness-guardrails`, `lint`, `test-backend`, and `test-frontend`, while marking `security-scan` as an explicit advisory audit job.
5. **Runtime Observability & E2E Verification Loops**:
   - Add `./local.sh diag` (container status, HTTP health probes, DB/Redis ping, recent error/panic log digest) and `./local.sh smoke` (invokes `.harness/scripts/e2e-smoke.sh`).
   - Add `.harness/e2e-invariants.json` (machine-readable full-stack & security invariants) and zero-dependency `.harness/scripts/e2e-smoke.sh` (also runnable via `E2E=true ./verify.sh`).
   - Add `.agents/workflows/e2e-validate.md` (Chrome DevTools / Browser UI validation SOP for frontend changes).
6. **Self-Testing Harness Suite (`.harness/scripts/test-harness.sh`)**:
   - Deterministic test suite with mutation checks verifying `devin-pre-exec.sh`, `check-harness-hygiene.sh`, `check-spec-scope.sh`, and `e2e-smoke.sh` (both positive and negative/failing paths).
   - Expose `make harness-test` and `make install-hooks` in `Makefile`.

---

## Allowed files
- `context/feature_specs/95_harness_engineering_hardening.md`
- `context/progress_tracker.md`
- `context/archive/progress_tracker_history.md`
- `context/ai_workflow_rules.md`
- `AGENTS.md`
- `.autopilot/PROGRESS.md`
- `.harness/**`
- `.claude/settings.json`
- `.agents/workflows/e2e-validate.md`
- `.agents/workflows/review-diff.md`
- `.github/workflows/ci.yml`
- `.github/workflows/ci-go.yml`
- `.github/workflows/ci-frontend.yml`
- `.golangci.yml` (v2 schema migration required for Go 1.26 CI compatibility with `golangci-lint-action@v7`)
- `verify.sh`
- `local.sh`
- `Makefile`
- `Caddyfile` (single-line `@blockedPaths` matcher fix caught by E2E smoke)
- `Caddyfile.local` (single-line `@blockedPaths` matcher fix caught by E2E smoke)

---

## 3. Acceptance Criteria
1. `context/progress_tracker.md` is <= 180 lines with historical ADRs safely archived in `context/archive/progress_tracker_history.md`, and `AGENTS.md` is <= 12 KiB.
2. `.harness/scripts/check-harness-hygiene.sh` passes on the repo and fails when hygiene invariants are mutated.
3. `.harness/scripts/devin-pre-exec.sh` blocks destructive git commands, `pkill`/`killall`, and shell tampering of Go/TS/Harness protected files, while allowing read-only inspection and normal commands.
4. `.claude/settings.json` and `.harness/scripts/install-git-hooks.sh` enforce the harness guardrails across Claude Code and local Git commits.
5. `.github/workflows/ci-go.yml` and `.github/workflows/ci-frontend.yml` are removed; `.github/workflows/ci.yml` includes `harness-guardrails`, strict diff-scoped `golangci-lint`, and `ci-gate`.
6. `./local.sh diag` and `./local.sh smoke` / `.harness/scripts/e2e-smoke.sh` work cleanly with `.harness/e2e-invariants.json` and `.agents/workflows/e2e-validate.md`.
7. `.harness/scripts/test-harness.sh` passes 100% (including mutation checks), and `ALLOW_PROTECTED_CHANGES=true ./verify.sh` passes cleanly.

# Spec 97: Context Doc Freshness, Local `golangci-lint` Parity & Headless Browser E2E Smoke

- **Status**: Completed
- **Owner**: AI Systems & Platform Engineering
- **Related ADR**: ADR-173
- **Depends On**: Spec 95 (`95_harness_engineering_hardening.md`), Spec 96 (`96_l3_skills_and_workflows_hygiene.md`)

---

## 1. Context & Problem Statement

A final audit of the SubStreamEdu harness identified the last 4 gaps separating the repository from 10/10 operational maturity:
1. **HTTP-Only E2E**: `.harness/scripts/e2e-smoke.sh` verifies HTTP status codes and security headers, but does not render the React SPA in a real browser to catch uncaught JS exceptions, broken images, layout clipping, or mobile horizontal overflow.
2. **Local vs CI Linter Parity**: CI runs strict `golangci-lint` v2 (`@v7`), while local machines without `golangci-lint` fell back to `go vet`.
3. **Stale `context/` Documentation**: `context/project_overview.md`, `context/architecture.md`, `context/ui_context.md`, and `context/api_specs/dictionary_service.yaml` dated from September 2026 and omitted Books Reader (`/books`), Bulk Word Import (`POST /import`), Persistent Word Editing (`PATCH /items/:id`), SRS Session Filters, Lesson Studio, Pixzen Light Editorial theme, spring motion primitives, and local Mac runner (`local.sh`).
4. **Diagnostic Log Noise**: `./local.sh diag` printed 25 identical `traces export: exporter export timeout` lines from `notification-service` when Jaeger (`--monitoring`) was stopped, drowning real runtime errors.

---

## 2. Requirements

1. **Local Linter Parity**: Install `golangci-lint` v2 locally and validate `.golangci.yml` v2 syntax against all 5 Go microservices (`verify.sh` `--config` path alignment).
2. **Real Headless Browser E2E Smoke (`.harness/e2e/browser-smoke.mjs`)**:
   - Zero external npm dependencies (uses Node 24 native `WebSocket` + local Chrome/Chromium via Chrome DevTools Protocol with isolated ephemeral `--user-data-dir`).
   - Renders live routes (`/`, `/books`, `/videos`, `/dictionary`, `/learning`) on desktop (`1440x900`) and mobile (`390x844`).
   - Asserts: 0 uncaught `pageerror` exceptions, 0 HTTP 5xx network responses, 0 broken images (`naturalWidth === 0`), 0 horizontal overflow (`scrollWidth <= clientWidth`), interactive hero subtitle click on `/`, and zero navbar clipping on `/books`.
   - Expose via `./local.sh e2e` and `E2E_BROWSER=true ./verify.sh`.
3. **Context & OpenAPI Sync**: Update `context/project_overview.md`, `context/architecture.md`, `context/ui_context.md`, and `context/api_specs/dictionary_service.yaml` to reflect actual implemented features and endpoints.
4. **Clean `./local.sh diag` Signal**: Collapse expected OTel Jaeger-off timeouts into a single summary line so real errors stand out immediately.

---

## Allowed files
- `context/feature_specs/97_context_sync_lint_parity_and_playwright_e2e.md`
- `context/project_overview.md`
- `context/architecture.md`
- `context/ui_context.md`
- `context/api_specs/dictionary_service.yaml`
- `context/progress_tracker.md`
- `.harness/e2e/browser-smoke.mjs`
- `.harness/scripts/check-harness-hygiene.sh`
- `local.sh`
- `verify.sh`
- `AGENTS.md`

---

## 3. Acceptance Criteria
1. `golangci-lint --version` reports v2 locally and `verify.sh` runs `golangci-lint` cleanly with `--config=../.golangci.yml`.
2. `./local.sh e2e` executes headless Chromium against `http://localhost` and passes all desktop + mobile visual/runtime assertions with zero uncaught errors.
3. `./local.sh diag` filters expected Jaeger-off OTel export timeouts into a single summary note.
4. `context/project_overview.md`, `context/architecture.md`, `context/ui_context.md`, and `context/api_specs/dictionary_service.yaml` accurately document current routes, themes, and capabilities.
5. `check-harness-hygiene.sh`, `make harness-test`, `./local.sh smoke`, `./local.sh e2e`, and `verify.sh` all pass cleanly.

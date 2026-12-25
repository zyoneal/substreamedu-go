# SubStreamEdu: Progress Tracker

## Status Board

- **Current Phase**: Phase 2: Product Feature Expansion & Engineering Excellence
- **In Progress**: None
- **Backlog**: None
- **Recent Completed**:
  - **Spec 195**: Public homepage scene: a WebGL 2 sculpture that reads as an English phrase from the front and as its meaning from the side, self-running first screen, memory and dictionary chapters; promo video removed from `/`.
  - **Spec 161 (ADR-179)**: Security & scheduling fixes: per-client gateway limit, Spotify removed, JWT revocation on logout, guest AI quota, rollback-safe migrations, mandatory pre-deploy dumps, fast answers graded GOOD.
  - **Spec 114**: Unslop Web Floor Sweep, Action-First Dashboard & Quiet Instrument HomePage — reduced `unslop-anything` findings from 256→173 (`noticeable` 76→12; 0 `oops-error`/`focus-removed`/`placeholder-label`/`slop-gradient`/`glow-shadow`), upgraded `Row` to native `<button>`, redesigned `DashboardPage` to action-first Today + hairline format rows, removed `HomePage` marquees/parallax/morphing, synced `DESIGN.md`, and extended `check-design-tokens.sh`.
  - **Spec 113 (ADR-178)**: Teacher Learning Groups MVP & Hardening (Phase 0) — added migration `000010_create_learning_groups` (`learning_groups`, `group_members`, `group_lessons`) in `dictionary-service`, JWT-authenticated `/api/dictionary/groups` API with Crockford `XXXX-XXXX` invite codes, member-scoped progress CTE (`card_type = 0`), join rate-limit (10/min), group/member caps (100/200), `/profile`, `/groups`, `/groups/:groupId`, and redesigned `DashboardPage`.
  - **Spec 112**: Dashboard 7-Day FSRS Due Forecast — added `upcomingDue` (`[]int64`, 7-day timezone-aware bucketing) to `dictionary-service` `/srs/stats`, built zero-dependency tokenized SVG primitive `DueForecastChart` in `src/components/ui/`, integrated it into `DashboardTelemetryCards`, and clamped `dashboardItemVariants` spring to `200ms`.
  - **Spec 111**: Frontend Dead Dependency Cleanup — removed 26 zero-usage packages (310 total packages pruned, incl. `sharp`, `ag-charts-*`, `leaflet*`, `video.js`, `plyr`, `lenis`, `moment`, `dayjs`) and stale `react-input-mask.d.ts` from `substreamedu-frontend/`.
  - **Spec 101 (ADR-177)**: P0 System Resilience — aligned `dictionary-service` `pgxpool` (`MaxConns=25`, `MinConns=5`) & Compose Postgres (`max_connections=150`, `768M`), upgraded Outbox with migration `000009` + atomic `FOR UPDATE SKIP LOCKED` lease claiming + exponential backoff retries (10 attempts, 5s–10m cap) + persisted `last_error`, added optional S3/R2/rclone offsite backups & automatic rollback to `deploy.sh`, and synced `architecture.md`.
  - **Spec 100 (ADR-176)**: Freehand-Aligned Lean Harness — compressed `AGENTS.md` (<= 6 KiB, on-demand Pre-Flight), added `MAX_TRACKER_BYTES=8192` anti-bloat gate to `check-harness-hygiene.sh`, pruned 15 overlapping generic UI skills + 6 workflows, de-prescribed `ai_workflow_rules.md`, upgraded `check-spec-scope.sh` Fast-Path (`<= 250` non-test LOC), added per-service Go scoping in `verify.sh`, and expanded `test-harness.sh` mutation suite.
  - **Spec 99 (ADR-175)**: Flashcards 2-Card AI Sentence Pair Mode — extended `POST /api/dictionary/practice/evaluate-sentence` backward-compatibly for 1–5 target words (`words[]`, `word_checks`, `missing_words`), added inline `Swipe cards` / `2-Word Sentence` switcher on `/learning`, `pairSessionUtils.ts`, `handleBatchRating`, and tokenized Pixzen `SentencePairWorkspace`.
  - **Spec 98 (ADR-174)**: Design System Unification, Dual-Surface UI Kit & Visual E2E Loop — unified Espresso/Pixzen tokens in `src/styles/tokens.css`, rebuilt `src/components/ui/` primitives + `/ui-kit` showcase, upgraded `StudentLessonPage` & `NotFoundPage`, added `substreamedu-design-scaling` skill, diff-scoped `check-design-tokens.sh`, and `CAPTURE_SCREENSHOTS=true` CDP captures.
  - **Spec 97 (ADR-173)**: Context Doc Freshness, Local `golangci-lint` Parity & Browser E2E — aligned local `golangci-lint` v2 with CI, built zero-dependency `.harness/e2e/browser-smoke.mjs` (`./local.sh e2e`, `E2E_BROWSER=true ./verify.sh`), synced `context/` docs & OpenAPI specs, and collapsed Jaeger-off OTel timeouts in `./local.sh diag`.

> Historical task logs (ADR-001 through ADR-172, Specs 01–96) are archived in [`context/archive/progress_tracker_history.md`](file:///Users/test/Desktop/substreamedu-go/context/archive/progress_tracker_history.md).

---

## Architectural Decisions Log (Recent)

### ADR-178: Teacher Learning Groups Co-Located in Dictionary Service (Spec 113)
- **Status**: Accepted
- **Decision**: Co-located `learning_groups`, `group_members`, and `group_lessons` (migration `000010`) inside `substreamedu-dictionary-service-go` under `/api/dictionary/groups/*` with member-scoped CTE telemetry (`card_type = 0`), 10/min join rate-limit, 100 groups/teacher & 200 members/group caps, and JWT `sub` email sync.
- **Consequences**: Direct FK integrity with `lessons(id)` and single-DB progress queries without cross-service N+1 hops; zero Gateway route changes needed.

### ADR-177: P0 Resilience — DB Pool Ceiling, SKIP LOCKED Outbox Retries & Deploy Rollback (Spec 101)
- **Status**: Accepted
- **Decision**: Capped `dictionary-service` `pgxpool.MaxConns=25` (aggregate ceiling `60 <= 150` Postgres `max_connections` in `docker-compose.yml`); added migration `000009_outbox_retry_and_lease` with atomic `FOR UPDATE SKIP LOCKED` lease claiming (zero DB tx held across Kafka I/O) and 10-attempt exponential backoff (5s–10m cap, >38m outage tolerance) before `DEAD_LETTER`; added optional S3/R2/rclone offsite `pg_dump` upload and automatic image/git rollback on failed healthchecks to `deploy.sh`; removed stale `pgvector` HNSW references in `context/architecture.md`.
- **Consequences**: Prevents connection starvation under load, makes Outbox safe for multi-replica polling and Kafka restarts, removes single-disk backup SPOF (when configured), and restores last-known-good containers automatically on failed deploys.

### ADR-176: Freehand-Aligned Lean Harness, Byte-Capped Anti-Entropy & Per-Service Verification (Spec 100)
- **Status**: Accepted
- **Context**: Auditing SubStreamEdu's harness against arXiv:2612.02442 (*Freehand*) showed strong environment verifiers (`.harness/`, `verify.sh`) paired with ~15K-token upfront prompt/Pre-Flight bloat (`progress_tracker.md` passed `<= 180` lines at 24.3 KB, 15 overlapping generic UI skills competed with `substreamedu-design-scaling`, rigid prose rules duplicated hooks, Fast-Path penalized tests at 100 LOC, and `verify.sh` tested all 5 Go services on any single-service change).
- **Decision**:
  1. Compressed `AGENTS.md` to `<= 6 KiB` with on-demand context pointers, archived Specs 90–96, and added `MAX_TRACKER_BYTES=8192` + `MAX_AGENTS_BYTES=6144` to `check-harness-hygiene.sh`.
  2. Pruned 15 overlapping generic UI/copy skills + 6 companion workflows and synced `skills-lock.json`.
  3. De-prescribed `context/ai_workflow_rules.md` (removed hook-duplicating prose, rigid line-count caps, and artificial user-stop triggers; made Mutation Check & `/review-loop` risk-tiered; added frontier vs. lower-tier guidance).
  4. Upgraded `check-spec-scope.sh` Fast-Path to `<= 250` non-test LOC (`*_test.go`, `*.test.ts(x)`, `*.spec.ts(x)` excluded) and scoped `verify.sh` Go lint/tests to touched services only (falling back to all 5 on `FULL_VERIFY=true` or shared/harness edits).
- **Consequences**: >60% lower session context tax, faster Go edit-verify loops, zero loss of deterministic safety/DoD gates, and mutation-tested hygiene/scope/scoping invariants.

### ADR-175: Backward-Compatible Multi-Word Sentence Evaluation & Inline 2-Card Study Mode (Spec 99)
- **Status**: Accepted
- **Decision**: Extended `POST /api/dictionary/practice/evaluate-sentence` with `words[]` (1–5 items), `word_checks`, and contradiction-proof `is_correct = false` enforcement; added persisted `Swipe cards` / `2-Word Sentence` switcher (`SegmentedControl`), distinct-word pairing, and batch FSRS rating on `/learning`.
- **Consequences**: Full backward compatibility for single-word practice with zero DB migrations.

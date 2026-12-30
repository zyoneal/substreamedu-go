# SubStreamEdu: Progress Tracker

## Status Board

- **Current Phase**: Phase 2: Product Feature Expansion & Engineering Excellence
- **In Progress**: Spec 232, production release (DNS switch by the owner)
- **Backlog**: None
- **Recent Completed**:
  - **Spec 235**: A session ends with the cards left today.
  - **Spec 231**: One daily plan for review and dashboard. Linked directions, timed retries, independent writing, validated per-direction FSRS scaling, day 7/30 checks. Migration 17 before SPA.
  - **Spec 198**: Practice as a walk through rooms: every card of `/learning` and `/review-demo` is a sculpture that turns to its answer; «Remember» leads through it, «Again» turns it to dust.
  - **Spec 199**: Dictionary as a city: every saved word is a building with English and its translation on the walls; the search flies to the word, collections, themes and the word list stand below.
  - **Spec 200**: One collection as a wall of bars that roll from English to the meaning; long collections draw only visible rows.
  - **Spec 201**: Choosing a video as a hall of solid screens; its subtitle rolls.
  - **Spec 202**: Watching as a cinema room: the light goes out while the video plays, the subtitle is a bar that turns to the translation, saved words mark the timeline.
  - **Spec 203**: Songs as a solid equalizer: a key is a song, a press opens it at once, a word of the lyrics is translated by one press.
  - **Spec 204**: The translation popover as a solid bar at the word that rolls to the translation, the same on every page; nothing in it scrolls.
  - **Spec 205**: Open-source UI review: Radix rules for windows (`useDialog`) and hints (`data-tip`), an Inter subset for transcription, one Lucide stroke, keyboard in lists.
  - **Spec 206**: Classes as solid benches with their members on them; a new class is written on its bench while it is typed.
  - **Spec 207**: One class as a class photo before its whiteboard: who did the homework stands on it, the words are a wall of bricks.
  - **Spec 208**: Account as the visitor's own bench, the Telegram reminder as a clock of cubes, 404 as a phrase, loading in the color of the coming page.
  - **Spec 209**: Lessons as solid books in a teacher's pile.
  - **Spec 210**: A lesson as the layers of its book.
  - **Spec 212**: Windows as solids: a bar opens into its sheet, the same `Modal` everywhere.
  - **Spec 211**: Own texts on the paper of a solid typewriter: its keys are the levels.
  - **Spec 213**: Admin panel as four benches with the visitors who came that far; `/ui-kit` in any chosen room.
  - **Spec 214**: Books as solid volumes, subtitle files as a drum, plans as blocks.
  - **Spec 215**: Practice with a sentence on solid bars; `/dashboard` counts what practice holds.
  - **Spec 216**: Dialogue and exercises after a session on solid bars.
  - **Spec 220**: axios 1.23.0; unused code removed.
  - **Spec 161 (ADR-179)**: Security & scheduling fixes: per-client gateway limit, Spotify removed, JWT revocation on logout, guest AI quota, rollback-safe migrations, mandatory pre-deploy dumps, fast answers graded GOOD.
  - **Spec 113 (ADR-178)**: Teacher Learning Groups MVP & Hardening (Phase 0) — added migration `000010_create_learning_groups` (`learning_groups`, `group_members`, `group_lessons`) in `dictionary-service`, JWT-authenticated `/api/dictionary/groups` API with Crockford `XXXX-XXXX` invite codes, member-scoped progress CTE (`card_type = 0`), join rate-limit (10/min), group/member caps (100/200), `/profile`, `/groups`, `/groups/:groupId`, and redesigned `DashboardPage`.
  - **Spec 101 (ADR-177)**: P0 System Resilience — aligned `dictionary-service` `pgxpool` (`MaxConns=25`, `MinConns=5`) & Compose Postgres (`max_connections=150`, `768M`), upgraded Outbox with migration `000009` + atomic `FOR UPDATE SKIP LOCKED` lease claiming + exponential backoff retries (10 attempts, 5s–10m cap) + persisted `last_error`, added optional S3/R2/rclone offsite backups & automatic rollback to `deploy.sh`, and synced `architecture.md`.

> Historical task logs (ADR-001 through ADR-172, Specs 01–96) are archived in [`context/archive/progress_tracker_history.md`](file:///Users/test/Desktop/substreamedu-go/context/archive/progress_tracker_history.md).

---

## Architectural Decisions Log (Recent)

### Specs 233–234 · Word saves
Index highlights, render open pages and merge confirmed saves. Keep the selected range and sentence. Check contextual verb lemmas against English morphology.

### Spec 226 · Word pictures
Return a definition and ranked picture per sense so switching is local and saves a coherent pair.

### Spec 223 · Learner definitions
Use context to select a sense, then explain it in the learning language so the definition works on its own. Keep the existing response fields and version the translation cache.

### Spec 224 · Guest homepage
Keep the video demo and link straight to the first lesson. A tap holds the translation. Without WebGL or with reduced motion, both chapters stay in normal document flow.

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

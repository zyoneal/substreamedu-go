# AGENTS.md: SubStreamEdu

AI language-learning platform (YouTube/films/SRT-VTT, EPUB/TXT books, FSRS spaced repetition, Telegram bot).
Harness principle: **the environment enforces safety boundaries and DoD (`.harness/`, `verify.sh`); the model decides how to solve the task**.

## 1. On-Demand Context Map (read only what the task needs)

- **Service gotchas** (read before editing a module; `<= 2 KiB` each): `substreamedu-dictionary-service-go/GOTCHAS.md`, `substreamedu-iam-service-go/GOTCHAS.md`, `substreamedu-frontend/GOTCHAS.md`
- **Product & architecture**: [`context/project_overview.md`](file:///Users/test/Desktop/substreamedu-go/context/project_overview.md), [`context/architecture.md`](file:///Users/test/Desktop/substreamedu-go/context/architecture.md)
- **Go services**: [`context/code_standards.md`](file:///Users/test/Desktop/substreamedu-go/context/code_standards.md), [`context/api_specs/`](file:///Users/test/Desktop/substreamedu-go/context/api_specs/), [`context/expected_load.md`](file:///Users/test/Desktop/substreamedu-go/context/expected_load.md)
- **Frontend SPA**: [`DESIGN.md`](file:///Users/test/Desktop/substreamedu-go/DESIGN.md), [`context/ui_context.md`](file:///Users/test/Desktop/substreamedu-go/context/ui_context.md), live `/ui-kit`, skill `substreamedu-design-scaling`
- **Standards & tracker** (`<= 8 KiB` / `<= 180` lines): [`context/ai_workflow_rules.md`](file:///Users/test/Desktop/substreamedu-go/context/ai_workflow_rules.md), [`CONTEXT.md`](file:///Users/test/Desktop/substreamedu-go/CONTEXT.md), [`context/progress_tracker.md`](file:///Users/test/Desktop/substreamedu-go/context/progress_tracker.md) (archive: [`context/archive/progress_tracker_history.md`](file:///Users/test/Desktop/substreamedu-go/context/archive/progress_tracker_history.md))

- **Agent tools**: `sse-coverage` (changed Go/React lines), `sse-checkpoint` (handoff/resume) in `.agents/skills/`. Claude also exposes `/sse-build-fix`, `/sse-review-diff` and `/sse-verify`.

## 2. Services & CLI Levers

| Component | Role |
|---|---|
| `substreamedu-gateway-go/` | Ingress (`:8080`), rate-limit, Redis JWT revocation |
| `substreamedu-iam-service-go/` | Users, Google OAuth2, JWT, quotas, promos (`:3002`, `sse_iam`) |
| `substreamedu-dictionary-service-go/` | Dictionary, FSRS, Anki/CSV, AI translate/lessons (`:3003`, `substreamedu_dictionary`) |
| `substreamedu-media-service-go/` | SRT/VTT, YouTube metadata, SubDL (`:3004`, `substreamedu_media`) |
| `substreamedu-notification-service-go/` | Telegram bot, Kafka consumer (`:3005`) |
| `substreamedu-frontend/src/` | React 18 + TS SPA (Dual-Surface: Pixzen Editorial & Cinematic Espresso) |
| `.harness/` & `verify.sh` | Deterministic guards, anti-tamper, E2E smoke & CDP browser checks |

| Command | Purpose |
|---|---|
| `./verify.sh` (`make verify`) | **Single DoD**: hygiene + anti-tamper + spec-scope + diff-scoped Go/FE checks + `Verified HEAD SHA` (`QUIET=true` compact output; `FULL_VERIFY=true` full tree) |
| `./local.sh` / `diag` / `smoke` / `e2e` | Local stack (`:80`, `:3000`), runtime diag, HTTP/security smoke, headless Chromium CDP E2E |
| `E2E=true E2E_BROWSER=true ./verify.sh` | DoD + live HTTP & browser E2E against local stack |
| `make harness-test` / `make install-hooks` | Harness self-tests + mutation checks / install git `pre-commit` hook |

## 3. Non-Negotiable Invariants

- **Zero-Trust Auth**: Mutating routes (`POST`/`PUT`/`PATCH`/`DELETE`) read `userId` strictly from verified JWT (`c.Get("userId")`), never query/headers.
- **Events & Migrations**: Cross-service events use Transactional Outbox + Kafka; schema changes use versioned `*.up.sql`/`*.down.sql` only.
- **UI Tokens**: Use [`DESIGN.md`](file:///Users/test/Desktop/substreamedu-go/DESIGN.md) + `src/styles/tokens.css` (Pixzen/Espresso, `Geist`) & `src/components/ui/`; zero `#hex` or UI emojis (`check-design-tokens.sh`).
- **Env vars** (`.env` reads hook-blocked; refer by name): `JWT_SECRET`, `INTERNAL_SERVICE_KEY`, `DEEPSEEK_API_KEY`, `GROQ_API_KEY`, `GEMINI_API_KEY`, `SUBDL_API_KEY`, `YOUTUBE_API_KEY`, `TELEGRAM_BOT_TOKEN`, `SRS_GATE_PRODUCTION_CARDS`.
- **Environment > Prose**: Anti-tamper (`check-protected-files.sh`), destructive/secret blocking (`devin-pre-exec.sh`), and scope (`check-spec-scope.sh`) are enforced mechanically; chore edits require `ALLOW_PROTECTED_CHANGES=true`.

## 4. Workflow Modes

1. **Fast-Path vs. Spec**: `<= 250` non-test LOC (no contract/DB/dep change) -> RED->GREEN + `./verify.sh`; larger/contract/cross-service work -> spec with `## Allowed files` in [`context/feature_specs/`](file:///Users/test/Desktop/substreamedu-go/context/feature_specs/).
2. **Ship vs. Scout**: Ship passes `./verify.sh` on final `HEAD` (+ `./local.sh smoke`/`e2e` for UI); Scout is strictly read-only.
3. **Risk-Tiered Rigor**: High-risk changes (auth/IAM, quotas, FSRS, migrations, contracts) require Mutation Check + isolated review ([`.agents/workflows/review-loop.md`](file:///Users/test/Desktop/substreamedu-go/.agents/workflows/review-loop.md)).
4. **Model Tier**: Frontier models use this map + CLI verifiers; lower-tier models load step-by-step skills (`spec-writer`, `fast-fix`, `tdd`).

<!-- autopilot:start -->
## 5. Autopilot Integration

Full brief-to-build runs use `/autopilot` ([`.agents/skills/autopilot/SKILL.md`](file:///Users/test/Desktop/substreamedu-go/.agents/skills/autopilot/SKILL.md)); artifacts live in `.autopilot/`.
- ADRs live in [`context/progress_tracker.md`](file:///Users/test/Desktop/substreamedu-go/context/progress_tracker.md); [`.autopilot/PROGRESS.md`](file:///Users/test/Desktop/substreamedu-go/.autopilot/PROGRESS.md) tracks standing agreements and carry-over tails only.
- Changes since last Autopilot build: `git log --oneline "$(git log -1 --format=%h --grep='^Autopilot: сборка сдана')"..HEAD -- . ':(exclude).autopilot'`
- Commit title `Autopilot: сборка сдана` is reserved exclusively for `/autopilot`.
<!-- autopilot:end -->

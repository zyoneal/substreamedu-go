# 160. AI Eval CI/CD Gate, Trajectory Verification & Nightly Drift Alerts

- **Status**: Done
- **Builds on**: Spec 129 (`context/feature_specs/129_llm_prompt_eval_suite.md`)
- **Service Scope**: `substreamedu-dictionary-service-go`, `.github/workflows/`

---

## Context & Problem Statement

Spec 129 introduced an offline and opt-in live LLM evaluation suite in `substreamedu-dictionary-service-go/internal/service/eval_runner_test.go` covering three core flows (`translation`, `sentence_eval`, `lesson_grounding`). However, four production gaps remain:

1. **No regression gate**: `TestLLMEvalLive` runs only manually, does not fail on regressions, and has no checked-in baseline to compare against. A one-line edit in `ai_prompts.go` or `ai_lesson_generator.go` can degrade idiom accuracy, latency, or token spend without blocking a PR.
2. **No silent model-drift detection**: `callWithFallback` (`ai_provider_client.go:20-68`) depends on external providers (`deepseek-chat` → `gemini-3.1-flash-lite` → `openai/gpt-oss-20b`). Provider-side model updates or rate-limit shifts are only discovered after users report broken translations or lessons.
3. **Output-only verification (blind to trajectory & cost)**: `callWithFallback` returns `(string, error)` and discards provider metadata and `usage` token counts (`dto.DeepSeekResponse` at `dto.go:278` only decodes `Choices`). If DeepSeek silently fails and Gemini/Groq handles the request, or if fallback/repair paths fire unexpectedly, output-only tests stay green while latency, cost, and quality silently drift.
4. **No prompt token-budget guard**: Offline CI does not check whether prompt templates grew past token budgets or whether per-provider fallback quality (`EVAL_PROVIDER=deepseek|gemini|groq`) remains acceptable.

---

## Design Options (Design It Twice)

| Criterion | Option A: External Eval Stack (Promptfoo / Python runner + LangSmith) | Option B (Chosen): Go-Native Trajectory Metadata + Baseline Comparator + GitHub Actions & Telegram |
|---|---|---|
| **Locality of change** | Adds Node/Python runtime, YAML prompt duplication, and external SaaS account | Reuses existing Go `AIService`, `eval_runner_test.go`, `testdata/evals/`, Prometheus `metrics.go`, and GitHub Actions |
| **Testability through public seam** | Tests HTTP layer or duplicates prompt logic outside Go | Tests exact Go `AIService` methods (`TranslateWithContext`, `EvaluateSentence`, `GenerateLessonPlan`) and `callWithFallback` directly |
| **Operational risk** | Extra secrets, third-party SaaS latency/cost, drift between Go prompts and YAML | Zero new runtime dependencies; live calls strictly opt-in (`EVAL_LIVE=true`), zero impact on `./verify.sh` |
| **Migration / maintenance cost** | High (dual maintenance of Go structs & external eval harness) | Low (~300 LOC Go + 1 small baseline comparator + 2 workflow definitions) |

**Decision**: Choose **Option B** because it tests the exact Go production seam with zero new runtime/SaaS dependencies while reusing our existing Prometheus metrics and Telegram alerting channel.

---

## Requirements & Architecture

### 1. In Scope

1. **Provider Call Telemetry & Trajectory Metadata (`ai_provider_client.go`, `dto.go`, `metrics.go`)**
   - Extend `dto.DeepSeekResponse` with optional `Usage` (`prompt_tokens`, `completion_tokens`, `total_tokens`) and parse Gemini `usageMetadata` (`promptTokenCount`, `candidatesTokenCount`).
   - Add an internal `llmCallMeta` struct (`Provider`, `Model`, `FallbackCount`, `PromptTokens`, `CompletionTokens`, `LatencyMs`) populated by a new internal helper `callWithFallbackMeta(ctx, dsReq)` while keeping `callWithFallback` backward-compatible for callers that do not need metadata (or propagating meta via optional context/hook observer on `AIService`).
   - Record Prometheus metrics in `metrics.go`:
     - `substreamedu_llm_requests_total{provider,model,flow,status}`
     - `substreamedu_llm_fallback_total{from_provider,to_provider}`
     - `substreamedu_llm_tokens_total{provider,model,type}` (`prompt` / `completion`)
     - `substreamedu_llm_latency_seconds{provider,model,flow}`

2. **Offline Token-Budget & Trajectory Assertions (`eval_runner_test.go`)**
   - Extend `evalCaseResult` and `evalFlowSummary` with `provider_used`, `fallback_count`, `prompt_tokens`, `completion_tokens`, and `avg_tokens`.
   - In `TestLLMEvalOffline` (always runs in CI, zero network):
     - Assert prompt character/token ceiling per flow (catches accidental prompt bloat in `ai_prompts.go`).
     - Assert trajectory on mock calls: normal cases report `fallback_count == 0`; simulated primary outage reports `fallback_count == 1` and records the fallback provider.
   - Support `EVAL_PROVIDER=deepseek|gemini|groq` in `TestLLMEvalLive` to isolate and benchmark a single provider on demand.

3. **Baseline Comparison & Regression Gate (`testdata/evals/baseline.json`, `eval_baseline_test.go` or CLI comparator)**
   - Store versioned `substreamedu-dictionary-service-go/internal/service/testdata/evals/baseline.json` containing per-flow thresholds (`pass_rate`, `schema_valid_rate`, `latency_p95_ms`, `avg_tokens`, `max_fallback_rate`).
   - Add a deterministic comparator (`TestLLMEvalBaselineCompare` or `scripts/compare-eval-baseline.py`) that compares a generated `eval_report.json` against `baseline.json` and fails with a concise Markdown diff table if:
     - Any flow `pass_rate` drops below baseline (default tolerance: `0.0` for schema validity, `-0.05` configurable for live pass rate),
     - Any previously passing case regresses (`case_<id>_regression`),
     - `latency_p95_ms` regresses by `> 25%` (configurable),
     - `avg_tokens` regresses by `> 30%` (configurable),
     - `fallback_count > 0` on primary-healthy runs.
   - Support explicit baseline refresh via manual `workflow_dispatch` input `update_baseline: true` (never auto-updated on PRs).

4. **GitHub Actions Workflows (`.github/workflows/ci.yml`, `.github/workflows/ai-evals-nightly.yml`)**
   - **PR Eval Gate** (in `ci.yml` or dedicated `ai-eval-gate.yml`):
     - Add `ai_layer` path filter (`ai_prompts.go`, `ai_provider_client.go`, `ai_service.go`, `ai_lesson_generator.go`, `ai_exercise_generator.go`, `ai_categorizer.go`, `testdata/evals/**`).
     - When `ai_layer == 'true'` on a PR (and secrets are available, skipped gracefully on forks): run `EVAL_LIVE=true`, compare against `baseline.json`, post/update PR comment with the per-flow metrics table, and fail the check on regression.
   - **Nightly Drift Catcher** (`.github/workflows/ai-evals-nightly.yml`):
     - Triggered daily at `06:00 UTC` (`cron: '0 6 * * *'`) and via `workflow_dispatch` (with optional `provider` and `update_baseline` inputs).
     - Runs `TestLLMEvalLive` against production provider keys, compares against `baseline.json`, uploads `eval_report.json` as an artifact, and on any failure/regression sends a compact Markdown alert to Telegram using `TELEGRAM_BOT_TOKEN` + `TELEGRAM_ALERT_CHAT_ID` secrets (graceful no-op if chat ID secret is unset).

### 2. Out of Scope
- Replacing Docker Compose VPS deployment with Terraform/AWS ECS or ALB canary routing.
- Adding third-party observability SaaS (LangSmith / Helicone).
- Changing public HTTP API request/response contracts or database schemas.
- Expanding golden datasets to `SessionDialogue` / `Voice Recall` (tracked as a follow-up once the CI gate is live).

### 3. Contract, DB, Failure Modes & Load Impact
- **HTTP / Event Contracts**: No breaking changes. `dto.DeepSeekResponse` gains an optional `Usage` struct (backward compatible).
- **DB Migrations**: None required.
- **Failure Modes**:
  - Missing `Usage` field from any provider or mock server defaults cleanly to `0` tokens without failing JSON decode.
  - Missing `TELEGRAM_ALERT_CHAT_ID` logs a warning in the nightly workflow without masking the eval failure exit code.
  - Fork PRs without repo secrets skip live evals cleanly while still running `TestLLMEvalOffline` (token budget + trajectory mocks).
- **Load Impact**: Zero extra network requests in production; Prometheus counter/histogram increments are O(1) in-memory. Nightly eval executes ~30–40 LLM calls once per day.

---

## Allowed files

- `context/feature_specs/160_ai_eval_cicd_and_trajectory_gate.md`
- `context/progress_tracker.md`
- `substreamedu-dictionary-service-go/internal/dto/dto.go`
- `substreamedu-dictionary-service-go/internal/service/ai_provider_client.go`
- `substreamedu-dictionary-service-go/internal/service/ai_provider_client_test.go`
- `substreamedu-dictionary-service-go/internal/service/metrics.go`
- `substreamedu-dictionary-service-go/internal/service/eval_runner_test.go`
- `substreamedu-dictionary-service-go/internal/service/testdata/evals/baseline.json`
- `.github/workflows/ci.yml`
- `.github/workflows/ai-evals-nightly.yml`
- `.harness/scripts/compare-eval-baseline.py`

---

## Acceptance Criteria

1. **Telemetry & Usage Parsing**: Unit tests in `ai_provider_client_test.go` verify `PromptTokens`, `CompletionTokens`, `Provider`, `Model`, and `FallbackCount` for DeepSeek, Gemini, and Groq responses (including fallback from DeepSeek 503 → Gemini 200 and missing `usage` fields).
2. **Offline Prompt Budget & Trajectory**: `go test ./internal/service/... -run TestLLMEvalOffline` runs in < 5s with zero network calls, enforces prompt token budgets, and verifies fallback trajectory tags.
3. **Baseline Comparator**: Unit/CLI tests verify `compare-eval-baseline.py` exits `0` when metrics are within thresholds and exits non-zero with a readable Markdown regression table when `pass_rate`, `schema_valid_rate`, `latency_p95_ms`, `avg_tokens`, or `fallback_count` regresses.
4. **Provider Isolation**: `EVAL_LIVE=true EVAL_PROVIDER=gemini go test ./internal/service/... -run TestLLMEvalLive` routes all live eval cases strictly through the selected provider.
5. **Workflows Valid**: Both `.github/workflows/ci.yml` and `.github/workflows/ai-evals-nightly.yml` pass YAML/syntax checks, keep `./verify.sh` strictly offline, and post PR/Telegram summaries on regression.
6. **Harness Clean**: `./verify.sh` passes on final `HEAD` (note: touching `.github/workflows/` and `.harness/scripts/` requires `ALLOW_PROTECTED_CHANGES=true` per protected-files policy).

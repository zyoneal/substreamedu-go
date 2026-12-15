# 129. LLM Prompt Evaluation Suite (Translation, Sentence Practice & Lesson Grounding)

> Inspired by `rag_failure_diagnostics_clinic` and `agent_skills/evals` (`awesome-llm-apps`), aligned with `docs/PRODUCT_ROADMAP.md` ("измерять точность на размеченных примерах").

## Problem

SubStreamEdu relies on LLM prompts across three core user flows in `substreamedu-dictionary-service-go`:
1. **Contextual Translation** (`ai_service.go` — DeepSeek / Gemini / Groq fallback) for idioms, phrasal verbs, and polysemous words in subtitle context.
2. **Active Practice Sentence Evaluation** (`POST /api/dictionary/practice/evaluate-sentence`, Spec 99 — 1–5 target words, `word_checks`, contradiction-proof `is_correct`).
3. **Transcript-Grounded Lesson Generation** (`ai_lesson_generator.go`, Spec 126 — `cue_ref`, `source_type`, zero fabricated quotes).

Prompt or fallback changes are currently verified ad-hoc; regressions in idiom handling, JSON schema adherence, or contradiction handling are not measured against a labeled benchmark.

## Acceptance criteria

- Add a curated, versioned golden dataset (`testdata/evals/*.json`, ≥ 30 labeled cases total across the 3 flows: phrasal verbs, idioms, false friends, polysemy, 2-word sentence pairs with deliberate misuse/omission, and adversarial/short/multilingual subtitle transcripts).
- **Deterministic Offline Eval Mode** (default `go test ./internal/service/... -run TestLLMEvalOffline`): validates JSON parsing, grounding invariants, contradiction-proof `is_correct`, and fallback behavior against recorded/fixture provider responses with zero network calls and zero API cost.
- **Opt-In Live Provider Eval Mode** (`EVAL_LIVE=true go test ./internal/service/... -run TestLLMEvalLive`): runs the same golden dataset against configured providers (`DEEPSEEK_API_KEY`, `GEMINI_API_KEY`, `GROQ_API_KEY`), computes per-flow pass rate, schema-validity rate, latency p50/p95, and emits a structured JSON report (`eval_report.json`) compatible with `.agents/skills/notary/`.
- Failure taxonomy tags every failed case (`schema_invalid`, `hallucinated_quote`, `idiom_literal_translation`, `contradictory_verdict`, `provider_timeout`) so regressions are immediately diagnosable.
- Never runs live network calls during `./verify.sh` or CI unless `EVAL_LIVE=true` is explicitly set.

## Allowed files

- `context/feature_specs/129_llm_prompt_eval_suite.md`
- `substreamedu-dictionary-service-go/internal/service/eval_runner_test.go`
- `substreamedu-dictionary-service-go/internal/service/testdata/evals/`
- `docs/PRODUCT_ROADMAP.md`
- `.agents/skills/notary/`
- `.agents/skills/commit-archaeologist/`
- `.gitignore`

---
name: spec-writer
description: Turn a ticket into an approved spec in context/feature_specs/ before any implementation. Use for every Ship task (anything bigger than a ≤100-line single-concern fix, or any change to contracts, DB schema, dependencies or tooling).
argument-hint: "<N> <short description>"
---

# Spec writer

Goal: a spec a reviewer can approve in five minutes, with a change boundary (`## Allowed files`) that `.harness/scripts/check-spec-scope.sh` can enforce.

## 1. Discover (read-only)

1. Read the ticket text. Restate the problem in two sentences and list open questions.
2. Read `context/project_overview.md`, `context/architecture.md`, `context/expected_load.md`, and the relevant files in `context/api_specs/`.
3. Check `context/feature_specs/` and `context/progress_tracker.md` (Recent ADRs) for overlapping or conflicting work. Do not re-decide something an accepted ADR already settled; cite it instead.
4. Find the code involved: entry points (Gin handlers, Gateway routes, Kafka consumers, React hooks/components), the services they call, persistence (`pgxpool` repositories), and outbound clients. Note `path:line` for each.
5. Answer explicitly:
   - What is in scope and what is out of scope?
   - Which contracts change? Are the changes backward compatible?
   - Which DB migrations (`*.up.sql` / `*.down.sql`) are needed, and how do we roll back?
   - Failure modes: timeouts, retries, duplicates, partial failure. What does the caller see?
   - Load impact: extra queries per request, payload size, external API rate limits.

If an open question changes the design, ask the human now. Do not guess.

## 2. Design it twice

Write at least two genuinely different options (different seam, data flow, or ownership — not just different names). Compare them on locality of change, testability through a public seam, operational risk, and migration cost. Pick one and say why in one sentence.

## 3. Write the spec

1. Create `context/feature_specs/<N>_<snake_slug>.md` (next sequential spec number).
2. Include these mandatory sections: `Context & Problem Statement`, `Requirements & Architecture`, `## Allowed files`, and `Acceptance Criteria`.
3. Keep **`## Allowed files`** tight: list only the files/globs you expect to change in backticks (always include the spec file itself, `context/progress_tracker.md`, and touched test files).
4. Name concrete test cases at the public seam and E2E/browser checks where UI or cross-service flows change.
5. Set `Status: Draft` (or `In Progress` when the user explicitly requests immediate implementation in the same session).

## 4. Hand off

Post a summary: problem, chosen option and rejected alternative, contract/DB impact, allowed files. Wait for approval before writing production code unless the human explicitly instructed to proceed immediately.

## Done when

- The spec file exists in `context/feature_specs/`, is complete, and has a non-empty `## Allowed files` list.
- No production code has changed yet.

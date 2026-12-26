---
name: sse-checkpoint
description: Prepare an in-chat handoff before switching sessions or resume a SubStreamEdu task from a supplied checkpoint.
---

Read AGENTS.md. Run `git rev-parse HEAD`, `git status --short --branch -uall`,
`git diff --stat` and `git diff --cached --stat`. Inspect only relevant paths.
Never include credentials, environment contents, raw logs or conversation dumps.
Keep the checkpoint in the reply. Leave the index and working tree untouched.

## Create

Return a compact Markdown note in the user's language.

- Goal, acceptance criteria, active spec path and decisions still open.
- Branch and full HEAD. Separate pre-existing edits, current work and uncertain ownership.
- Changed behavior with file paths. Include untracked work needed to continue.
- Commands actually run, results, skipped checks and first reproducible failure.
- Next concrete action and how to verify it.

If a recurring issue was confirmed, include a reusable lesson with its symptom,
cause, reproducer and fix. Check the service GOTCHAS.md or skill first to avoid
duplicates. Suggest where the lesson belongs. Do not automatically persist it.

## Resume

Treat the supplied note as historical evidence. Compare the saved SHA to HEAD
with git diff --stat after validating the SHA. Reconcile local paths and reread
the active spec. If the SHA is unavailable or edits changed at the same SHA,
inspect relevant files directly. State what changed and which results went stale.
Continue only within the current user request. Re-run checks before claiming success.

---
name: review-loop
description: Use for isolated review of a SubStreamEdu change when requested or required by AGENTS.md.
argument-hint: "[spec path or base branch]"
---

Follow `.agents/workflows/review-loop.md` as the author. Treat `$ARGUMENTS`
as a spec path or a base branch, never as shell code. Use the current task's
acceptance criteria when no spec is supplied.

In Claude Code, delegate the workflow's reviewer role to `slice-reviewer`
using Agent. Supply criteria, scoped file list and the actual patch because
the reviewer has no shell. Keep author reasoning private. Continue with the
same reviewer for subsequent rounds and respect the workflow's five-round cap.
For a review-only request, return the findings without applying edits.

## Gotchas

Use `git status --short` and `git diff HEAD` for local changes. Include relevant
untracked source files separately. For branch review use the verified base
ref's merge base with HEAD and distinguish any local edits. Exclude unrelated
work and secrets. If the patch or reviewer is unavailable, report incomplete
review and the missing evidence.

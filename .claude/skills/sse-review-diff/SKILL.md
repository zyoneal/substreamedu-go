---
name: sse-review-diff
description: Review local SubStreamEdu changes for concrete regressions without editing.
disable-model-invocation: true
---

Read and follow `.agents/workflows/review-diff.md`. With no base, review staged
and unstaged edits and inspect relevant untracked sources listed by git status.
Treat arguments as a single Git revision only. Validate with git rev-parse
--verify --end-of-options and use the resulting commit hash for comparisons.

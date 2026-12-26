---
name: sse-build-fix
description: Reproduce and fix a failing SubStreamEdu build or verification stage.
disable-model-invocation: true
---

Read AGENTS.md and follow `.agents/skills/diagnosing-bugs/SKILL.md`.
Record existing edits. Reproduce the reported command or run `QUIET=true ./verify.sh`.
Isolate the first causal error in the affected Go module or frontend. Distinguish
missing tools and local services from source regressions. Apply the project scope
rules before editing. Fix one cause, rerun the failing command, then verify again.
Preserve checks, lockfiles and user changes. Report remaining failures and skipped stages.

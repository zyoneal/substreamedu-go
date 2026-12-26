---
name: sse-coverage
description: Measure test coverage on changed Go and React lines in SubStreamEdu and identify missing regression tests.
---

From the repository root, preview the scope, then collect coverage.

```sh
python3 .agents/skills/sse-coverage/scripts/coverage_diff.py --list
python3 .agents/skills/sse-coverage/scripts/coverage_diff.py
```

Default comparison uses the merge base with origin/main. Append `--base HEAD`
for local edits only. Use the same base for both runs. New files are included.
Each affected Go module runs go test, the frontend runs Jest. Profiles are temporary.
A failing command leaves the report incomplete. Diagnose the first failure.

Read the missed lines and their callers. Prioritize observable failures such as
a rejected save, stale response or duplicate event. Report path, line, missing
assertion and proposed scenario. For a measurement request stop here.
If asked to add tests, follow the project's TDD workflow, repeat with the same
base and finish with ./verify.sh. Preserve existing thresholds.

Only changed lines mapped to counters enter the denominator. Jest uses LCOV
line hits. Go approximates lines using statement block spans, including comments
and braces inside blocks. All overlapping blocks must execute for a hit.
Neither measure proves branch coverage. Investigate absent profile data separately.

Self-test with `python3 -B .agents/skills/sse-coverage/scripts/test_coverage_diff.py`.

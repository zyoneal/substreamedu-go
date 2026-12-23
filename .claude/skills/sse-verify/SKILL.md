---
name: sse-verify
description: Run the SubStreamEdu verification pipeline and summarize the first failure or verified revision.
argument-hint: "[full | e2e]"
disable-model-invocation: true
---

Select one command from the table using `$ARGUMENTS` as a literal option.
For unknown options, show usage. Run from the repository root.

| Option | Command |
| --- | --- |
| empty | `QUIET=true ./verify.sh` |
| full | `QUIET=true FULL_VERIFY=true ./verify.sh` |
| e2e | `QUIET=true E2E=true E2E_BROWSER=true ./verify.sh` |

Check `git status --short` before running. Report the selected mode, skipped
checks and the printed Verified HEAD SHA on success. Identify uncommitted
changes separately because the SHA alone cannot describe the working tree.

## Gotchas

The e2e mode expects a running local stack. On failure report the first
failing stage, relevant output and checks left unrun. Preserve the working
tree and guard settings. This command only verifies.

---
paths:
  - "substreamedu-*-go/internal/**/*.go"
  - "substreamedu-*-go/cmd/**/*.go"
---

Check the relevant section of `context/code_standards.md` before editing.
For service patterns, consult `.agents/skills/go-backend/SKILL.md`.
Run focused tests from the affected module so package paths resolve in go.work.
For public handler changes, compare the matching spec in `context/api_specs/`
with the client call sites before deciding whether the contract changes.

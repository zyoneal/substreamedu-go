# Spec 96: L3 Skills, Plugins & Workflows Hygiene (Garbage Collection)

- **Status**: Completed
- **Owner**: AI Systems & Platform Engineering
- **Related ADR**: ADR-172
- **Depends On**: Spec 95 (`95_harness_engineering_hardening.md`)

---

## 1. Context & Problem Statement

Following Spec 95, a full L3 audit of `.agents/` and `skills-lock.json` uncovered severe context and repository bloat:
1. **Dead / Broken Clones without `SKILL.md` (~16.9 MB, 870 files)**: `.agents/skills/software-copyright-materials` (10.6 MB), `.agents/skills/marketing-skills` (4.0 MB, 515 files), and `.agents/skills/remotion` (2.3 MB, 287 files after `substreamedu-reel/` was purged in Spec 72).
2. **Off-Stack Plugin & OS Junk**: `.agents/plugins/java-spring-boot-best-practices/` (Java/Spring Boot injected into every prompt in a Go+React repo) and `.agents/.DS_Store`.
3. **Global Skill Duplicates & Overlapping UI Bloat**: 9 workspace skills duplicated `~/.agents/skills/` (6 byte-identical), and 12+ overlapping UI/motion/copy skills diluted model routing, alongside 8 workflows referencing removed skills.
4. **Stale Paths & Stack Drift in Core Engineering Skills**: `spec-writer`, `fast-fix`, `cross-service-change`, `scout`, `security-audit`, and `diagnosing-bugs` still referenced `docs/specs/`, `.harness/verify.sh`, `.harness/templates/*`, Java `OrderService.java`, and `GORM` instead of `context/feature_specs/`, `./verify.sh`, `pgxpool`, and `./local.sh diag`.
5. **Orphan Entries in `skills-lock.json`**: 6 removed skills remained listed in `skills-lock.json`.

---

## 2. Requirements

1. Purge dead non-skill directories (`software-copyright-materials`, `marketing-skills`, `remotion`), off-stack `.agents/plugins/java-spring-boot-best-practices`, `.agents/.DS_Store`, global duplicates, overlapping UI/motion/copy skills, and orphaned workflows.
2. Retain a focused, high-signal roster:
   - **Engineering (14)**: `autopilot`, `codebase-design`, `cross-service-change`, `diagnosing-bugs`, `fast-fix`, `go-backend`, `react-conventions`, `scout`, `security-audit`, `spec-writer`, `tdd`, `typescript-patterns`, `ub-mode`, `vercel-react-best-practices`.
   - **UI / Motion / Copy (14, zero broken dependencies)**: `animate`, `better-accessibility`, `better-colors`, `better-interface`, `better-layout`, `better-typography`, `better-ui`, `better-writing`, `emil-design-eng`, `impeccable`, `landing-page-design`, `motion`, `perception-laws`, `stop-slop`, `visual-critique`.
3. Update `spec-writer`, `fast-fix`, `cross-service-change`, `scout`, `security-audit`, and `diagnosing-bugs` to match SubStreamEdu's real paths (`context/feature_specs/`, `./verify.sh`, `./local.sh diag`) and real Go/pgxpool/React stack.
4. Sync `skills-lock.json` strictly with installed locked workspace skills.
5. Extend `.harness/scripts/check-harness-hygiene.sh` (and mutation tests in `.harness/scripts/test-harness.sh`) to automatically reject skill directories missing `SKILL.md`, workflows referencing missing skills, and `.DS_Store` files inside `.agents/`.

---

## Allowed files
- `context/feature_specs/96_l3_skills_and_workflows_hygiene.md`
- `context/progress_tracker.md`
- `skills-lock.json`
- `.agents/**`
- `.harness/scripts/check-harness-hygiene.sh`
- `.harness/scripts/test-harness.sh`

---

## 3. Acceptance Criteria
1. Every directory in `.agents/skills/` contains a valid `SKILL.md`, and `.agents/plugins/java-spring-boot-best-practices` and `.agents/.DS_Store` are removed.
2. Zero `.agents/workflows/*.md` files reference deleted or nonexistent skills.
3. Core engineering skills (`spec-writer`, `fast-fix`, `cross-service-change`, `scout`, `security-audit`, `diagnosing-bugs`) contain zero references to `docs/specs/`, `.harness/verify.sh`, `.harness/templates/`, `OrderService.java`, or `GORM`.
4. `skills-lock.json` has zero orphan entries.
5. `.harness/scripts/check-harness-hygiene.sh` enforces L3 skill/workflow hygiene, and `make harness-test` passes 100% including new mutation checks.

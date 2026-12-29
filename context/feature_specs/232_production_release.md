# Production deployment of SubStreamEdu on a single VPS

Status: In Progress

## Context & Problem Statement
The old optional SSH action follows the tip of main after CI, which can have changed. A new VPS needs the current approved local database snapshot, HTTPS, repeatable releases and recoverable backups. Domain records remain under the owner's control.

## Requirements & Architecture
A. An SSH push from Actions needs a long-lived credential and a restricted remote command plus host pinning.
B. Chosen. A systemd timer fetches main over HTTPS from the public repository, requires a successful push CI on that exact commit, then builds locally in sequence and verifies the release. GitHub holds no production SSH key. Only the trusted main branch can ship. Installation of the privileged timer itself is a separate administrative operation. Use a lock, recheck the tip before rollout, preserve the last good images, check the actual SPA and gateway, and publish the release id only after health checks. Reject failed releases until retried or superseded. Keep third-party credentials outside the tree. One GitHub API lookup per pending poll. No new application contracts, migrations or workflow secrets. Database backups before changes and daily. Restore data deliberately, never automatically on application rollback.

## Acceptance Criteria
- Exercise rejected CI runs (failed, fork, PR and stale SHA), passing run, duplicate/no-op, failed rollout and automatic image rollback. `ops/test.sh` covers this and the production overlay, and runs on the server before every build. The protected CI workflow stays unchanged; `cd.yml` only confirms the public status.
- Restore three PostgreSQL dumps and shared media on a clean VPS, verify all rows and sequences. Only Caddy and SSH publicly reachable. Test the origin over loopback, then HTTPS after the owner switches DNS. Public status reflects a healthy commit.
- Verify full frontend tests including asynchronous pause rendering. Production frontend gets no server YouTube API key. A single Telegram bot consumes updates.
- Document operator access, pause, recovery, health checks and data retention.

## Allowed files
- `context/feature_specs/232_production_release.md`
- `context/progress_tracker.md`
- `docs/CD_SETUP_GUIDE.md`
- `ops/*.sh`
- `ops/*.jq`
- `ops/production.yml`
- `Caddyfile`
- `.env.example`
- `docker-compose.yml`
- `.github/workflows/cd.yml`
- `substreamedu-frontend/src/components/LearningPage/Flashcards.test.tsx`

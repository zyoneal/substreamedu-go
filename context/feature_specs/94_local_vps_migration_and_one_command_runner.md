# Spec 94: Local VPS Migration & One-Command Mac Runner

## Goal
Enable running the entire SubStreamEdu microservices stack (PostgreSQL + pgvector, Redis, Kafka/Zookeeper, all 5 Go microservices, React SPA, Caddy reverse proxy, and migrated production data/media) locally on macOS with a single command (`./local.sh`), without requiring a VPS or public domain.

## Scope & Design
1. **Local Reverse Proxy (`Caddyfile.local`)**: Mirrors production `Caddyfile` routing (`/api*`, `/auth*`, `/videos/*`, SPA static assets) over plain HTTP on `:80` (`http://localhost`) and `:3000` (`http://localhost:3000`) with no Let's Encrypt TLS or HSTS headers.
2. **Local Docker Compose Override (`docker-compose.local.yml`)**:
   - Exposes PostgreSQL (`127.0.0.1:5432`) and Gateway (`127.0.0.1:8080`) on loopback for local inspection.
   - Mounts `Caddyfile.local` and binds Caddy on ports `80` and `3000`.
   - Places monitoring containers (`prometheus`, `grafana`, `loki`, `promtail`, `jaeger`) under `profiles: ["monitoring"]` (with Grafana shifted to `127.0.0.1:3001`) so default local runs stay lightweight while preserving full observability on demand (`./local.sh up --monitoring`).
3. **One-Command Runner (`local.sh`)**:
   - Auto-starts Colima (`--cpu 4 --memory 6 --disk 40`) if Docker is stopped.
   - Supports `./local.sh` (`up`), `down`, `restart`, `status`, `logs`, `backup`, and `restore` (with automatic `substream_app` privilege grants and row-count verification).
4. **Git Hygiene (`.gitignore`)**: Ignores `backups/`, `shared_media/`, `logs/`, `*.dump`, and `.env.before-migration*.bak` so production dumps, media files, and secrets are never committed.

## Allowed files
- `.gitignore`
- `Caddyfile.local`
- `docker-compose.local.yml`
- `local.sh`
- `LOCAL_RUN.md`
- `context/feature_specs/94_local_vps_migration_and_one_command_runner.md`
- `context/progress_tracker.md`

## Acceptance Criteria
1. All three production databases (`sse_iam`, `substreamedu_dictionary`, `substreamedu_media`), `.env`, historical backups, and `shared_media/` are transferred from the VPS to the Mac.
2. `./local.sh up --build` starts Colima + all core containers cleanly and passes health checks.
3. `./local.sh restore` restores all three databases with exact row-count parity against the VPS manifest.
4. `http://localhost`, `http://localhost:3000`, `/api/health`, `/videos/*`, and authenticated DB queries work locally end-to-end.
5. `./verify.sh` passes cleanly.

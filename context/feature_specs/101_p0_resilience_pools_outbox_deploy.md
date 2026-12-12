# Spec 101: P0 System Resilience — Connection Pools, Outbox SKIP LOCKED + Retry, Offsite Backups & Auto-Rollback

- **Status**: Completed
- **Date**: 2026-12-05
- **Owner**: SubStreamEdu Engineering

---

## 1. Context & Problem Statement

An architectural audit against distributed-systems fundamentals (DDIA / failure-mode analysis) identified five P0 reliability gaps in SubStreamEdu's current single-node production stack:

1. **PostgreSQL connection pool mismatch**: `substreamedu-dictionary-service-go/cmd/server/main.go` configures `poolConfig.MaxConns = 100`, bringing the aggregate pool ceiling across services to `135` (`100 + 15 + 10 + 10`) against `max_connections=100` in `docker-compose.yml`. A traffic spike in `dictionary-service` can exhaust PostgreSQL connections and starve `iam-service` and `media-service`.
2. **Outbox concurrency & fragility during Kafka restarts**: `OutboxRepository.FindPending` uses a plain `SELECT` without `FOR UPDATE SKIP LOCKED` (duplicating events if multiple replicas run), and `OutboxProcessor` retries only 3 times over ~700ms before permanently marking events `DEAD_LETTER` without persisting `last_error`. A brief Kafka restart (~10–30s) drops events out of active delivery.
3. **Single-disk backup SPOF**: `deploy.sh` stores `pg_dump` backups only in local `./backups/`. Host disk failure loses both live PostgreSQL data and backups.
4. **No automated rollback on failed deploy**: `deploy.sh` exits non-zero when post-deploy healthchecks fail, leaving broken containers running instead of restoring the last known-good image tags.
5. **Documentation drift**: `context/architecture.md` still references `pgvector` `vector(384)` HNSW indexes, which were removed in dictionary migration `000004_drop_unused_embeddings`.

---

## 2. Requirements & Architecture

1. **PostgreSQL pool & Compose alignment**:
   - Set `dictionary-service` `poolConfig.MaxConns = 25`, `MinConns = 5`, `MaxConnLifetime = 30m`, `MaxConnIdleTime = 5m` (aggregate ceiling across all 4 DB services: `25 + 15 + 10 + 10 = 60`).
   - Raise `postgres` in `docker-compose.yml` to `max_connections=150`, `shared_buffers=192MB`, `effective_cache_size=512MB`, `memory: 768M` to provide safe headroom for app pools, `pg_dump`, and future 2x service replicas.
2. **Transactional Outbox with `FOR UPDATE SKIP LOCKED` lease & delayed backoff retries**:
   - Add migration `000009_outbox_retry_and_lease.{up,down}.sql` adding `retry_count`, `next_retry_at`, `locked_until`, `last_error`, and partial index `idx_outbox_events_claimable`.
   - Implement atomic `ClaimPending(ctx, limit, leaseDuration)` using a single `WITH claimed AS (... FOR UPDATE SKIP LOCKED) UPDATE ... RETURNING` statement so DB transactions/locks are never held across Kafka network I/O, multiple replicas never double-claim, and crashed worker leases expire automatically.
   - Update `OutboxProcessor` to use narrow interfaces (`OutboxStore`, `MessageWriter`), exponential backoff retries across a ~38+ minute window (up to 10 attempts, 5s base, 10m cap), bounded per-attempt Kafka write timeout (`5s`), and persisted `last_error` on `DEAD_LETTER`.
   - Add race-tested unit tests (`outbox_processor_test.go`, `outbox_repository_test.go`).
3. **Offsite backup upload & automated rollback in `deploy.sh`**:
   - Support optional offsite upload of newly created `pg_dump` archives via `BACKUP_S3_URI` (AWS S3 / Cloudflare R2 / Backblaze B2 with optional `BACKUP_S3_ENDPOINT_URL`) or `BACKUP_RCLONE_REMOTE`, documented in `.env.example`.
   - Snapshot pre-deploy running image IDs for services being rebuilt into rollback tags before `docker compose build`; if post-deploy health verification fails (and `ENABLE_AUTO_ROLLBACK=true`, default), restore previous image tags + previous git commit, restart affected services with `--no-build`, reload Caddy, and exit non-zero.
4. **Docs sync**:
   - Update `context/architecture.md` and record ADR-177 in `context/progress_tracker.md` (keeping `progress_tracker.md <= 8 KiB`).

---

## Allowed files

- `context/feature_specs/101_p0_resilience_pools_outbox_deploy.md`
- `context/architecture.md`
- `context/progress_tracker.md`
- `docker-compose.yml`
- `deploy.sh`
- `.env.example`
- `substreamedu-dictionary-service-go/cmd/server/main.go`
- `substreamedu-dictionary-service-go/internal/model/models.go`
- `substreamedu-dictionary-service-go/internal/repository/outbox_repository.go`
- `substreamedu-dictionary-service-go/internal/repository/outbox_repository_test.go`
- `substreamedu-dictionary-service-go/internal/repository/migrations/000009_outbox_retry_and_lease.up.sql`
- `substreamedu-dictionary-service-go/internal/repository/migrations/000009_outbox_retry_and_lease.down.sql`
- `substreamedu-dictionary-service-go/internal/service/outbox_processor.go`
- `substreamedu-dictionary-service-go/internal/service/outbox_processor_test.go`
- `substreamedu-dictionary-service-go/internal/service/outbox_service.go`

---

## 3. Acceptance Criteria

- [x] `dictionary-service` `MaxConns = 25`; sum of all service `MaxConns` (`60`) is well below `docker-compose.yml` Postgres `max_connections=150`.
- [x] Migration `000009_outbox_retry_and_lease.{up,down}.sql` is idempotent and reversible.
- [x] `OutboxRepository.ClaimPending` uses `FOR UPDATE SKIP LOCKED` + lease without holding any DB transaction during Kafka I/O.
- [x] `OutboxProcessor` tests verify happy path, exponential backoff scheduling on transient Kafka outages, dead-lettering with persisted `last_error` after max retries, and partial batch isolation under `go test -race`.
- [x] `deploy.sh` passes `bash -n`, supports optional S3/R2/rclone offsite backup upload, and implements automatic rollback on healthcheck failure.
- [x] `context/architecture.md` and `context/progress_tracker.md` are synced and pass harness hygiene checks (`<= 8 KiB`).
- [x] `./verify.sh` passes on final state.

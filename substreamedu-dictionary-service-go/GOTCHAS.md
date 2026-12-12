# GOTCHAS: substreamedu-dictionary-service-go

Read before editing this service (`:3003`, DB `substreamedu_dictionary`). Keep `<= 2 KiB`.

- **DB Pool Ceiling**: `pgxpool` is capped at `MaxConns=25`, `MinConns=5` so aggregate connections across all services stay `<= 60` (`docker-compose.yml` Postgres `max_connections=150`). Never raise pool size without checking aggregate budget.
- **Transactional Outbox (`SKIP LOCKED`)**: Cross-service events (`word-reviewed-events`) must be written in the same DB tx as the domain mutation and claimed via `FOR UPDATE SKIP LOCKED` lease (migration `000009`). Never hold a DB transaction open across Kafka I/O.
- **FSRS & Card Types**: Progress/mastery CTEs (e.g. Learning Groups, `/srs/stats`) filter `card_type = 0` (primary recognition cards) to avoid double-counting production cards (`SRS_GATE_PRODUCTION_CARDS`).
- **Zero-Trust Auth**: Extract `userId` strictly from `c.Get("userId")` (verified JWT middleware), never from query params or request headers. Inter-service calls (`Dictionary -> IAM`) use internal Docker DNS + `Internal-Service-Key`.
- **Migrations & Search**: Schema changes require paired `*.up.sql` / `*.down.sql` files (`golang-migrate`); never run runtime DDL. Substring search uses `pg_trgm` GIN indexes — `embedding` / HNSW was removed in `000004`.
- **Groups & Caps**: Learning groups live here (`000010`–`000012`) with Crockford `XXXX-XXXX` invite codes, 10/min join rate-limit, and caps (100 groups/teacher, 200 members/group).
- **Concurrency & Timeouts**: No synchronous HTTP handler may block `> 10s`. Bound every goroutine with `context.Context`; no cross-request mutable Go globals.

---
name: go-backend
description: SubStreamEdu Go 1.26 microservices guide (Gin, pgxpool/PostgreSQL, Redis, Kafka, OpenTelemetry, Zap). Covers service layout, HTTP/DTO conventions, JWT & internal-key auth, pgx/Outbox persistence, circuit breakers, graceful shutdown, and Go mistakes that still pass unit tests. Use when creating, modifying, reviewing, or debugging any Go microservice in substreamedu-*-go/.
license: MIT
compatibility: Go 1.26, Gin 1.12, pgx/v5, go-redis/v9, kafka-go, gobreaker, zap, OpenTelemetry.
---

# Go Microservices (SubStreamEdu)

Production rules and idioms for the 5 Go services in this workspace (`go.work`):

| Service | Port | DB / Broker | Owns |
| --- | --- | --- | --- |
| `substreamedu-gateway-go` | `:8080` | Redis | Ingress routing, rate-limit, CORS, JWT revocation cache |
| `substreamedu-iam-service-go` | `:3002` | `sse_iam`, Redis | Users, Google OAuth2, JWT issuance, quotas, promo codes |
| `substreamedu-dictionary-service-go` | `:3003` | `substreamedu_dictionary`, Redis, Kafka | Vocabulary, FSRS cards, Anki/CSV export, AI enrichment, outbox |
| `substreamedu-media-service-go` | `:3004` | `substreamedu_media`, Redis | SRT/VTT parsing, YouTube metadata, SubDL subtitle search |
| `substreamedu-notification-service-go` | `:3005` | PostgreSQL, Kafka | Telegram bot, daily flashcards, Kafka consumer |

## Layout and layering

```text
service-root/
├── cmd/server/main.go          # Wiring, config, graceful shutdown
└── internal/
    ├── apperror/               # Typed HTTP/domain errors
    ├── config/                 # Env loading & startup validation
    ├── dto/                    # Request/response structs + binding tags
    ├── handler/                # HTTP only: bind, extract userId, call service, write response
    ├── middleware/             # RequestID, Logger, Recovery, JWT auth, Internal-Service-Key
    ├── model/                  # Domain structs
    ├── repository/             # pgxpool SQL queries + migrations/ (*.up.sql / *.down.sql)
    ├── resilience/             # gobreaker circuit breakers & retry helpers
    ├── router/                 # Route registration (static paths before :params)
    ├── service/                # Business rules, transactions, outbox processor
    └── telemetry/              # OpenTelemetry tracer & Prometheus metrics
```

- Handlers do HTTP only; services hold business rules and know nothing about `*gin.Context`; repositories hold SQL and Redis queries.
- Every I/O function (DB, Redis, HTTP client, Kafka) takes `ctx context.Context` as its first parameter.
- Never ignore errors (`_ = ...` is banned in business logic; `errcheck` enforces `check-blank: true`). Wrap with `%w`: `fmt.Errorf("load due cards for user %s: %w", userID, err)`.
- Never use `log.Println` or `fmt.Printf`; inject `*zap.Logger` with structured fields.

## Mistakes that pass tests

These bugs pass unit tests with mocks and break in production:

- **Trusting caller-supplied `userId`.** Reading `?userId=...` or `X-User-Id` on `POST`/`PUT`/`PATCH`/`DELETE` allows IDOR. Always extract the authenticated user from the verified JWT context (`c.Get("userId")`). See [references/auth-security.md](references/auth-security.md).
- **Holding a `pgx.Tx` across network I/O.** Calling an LLM, IAM HTTP endpoint, or Kafka inside a transaction holds a pooled connection (`MaxConns = 25`) and row locks until timeout, exhausting the pool under load. Commit first or write to `outbox_events` in the same tx. See [references/data-pgx-outbox.md](references/data-pgx-outbox.md).
- **Raw `go func() { ... }()`.** Unbounded goroutines leak on shutdown, drop cancellation, and crash the entire process on an unrecovered panic. Pass a bounded `ctx`, recover panics with `zap.Error`, or dispatch to a bounded worker pool (max 3 concurrent heavy jobs). See [references/production-resilience.md](references/production-resilience.md).
- **High-cardinality Prometheus labels.** Passing `c.Request.URL.Path` (which contains UUIDs/IDs) instead of `c.FullPath()` into `CounterVec`/`HistogramVec` explodes time-series cardinality and OOMs Prometheus/Go.
- **Forgetting `return` after `c.JSON` / `c.AbortWithStatusJSON`.** Gin does not stop handler execution when you write a response; forgetting `return` runs the rest of the handler and corrupts the body or double-mutates state.
- **Pre-checking uniqueness instead of handling `23505`.** A `SELECT` before `INSERT` passes single-threaded tests and races under concurrent requests. Enforce a `UNIQUE` index and map PostgreSQL error code `23505` (`*pgconn.PgError`) to `409 Conflict`.
- **Forgetting `rows.Close()` + `rows.Err()` or `resp.Body.Close()`.** Leaks DB pool connections and TCP sockets under load. Always `defer rows.Close()` and check `if err := rows.Err(); err != nil` after the loop.
- **Timing leaks on secrets / OTP / internal keys.** Comparing `Internal-Service-Key` or OTP hashes with `==` leaks bytes via timing. Use `crypto/subtle.ConstantTimeCompare`.
- **Publishing to Kafka directly from a handler.** If Kafka is down or the DB commit fails afterward, state and events diverge. Always write `outbox_events` inside the DB transaction and let `OutboxProcessor` publish with retries + dead-letter routing.
- **Unbound SQL or runtime DDL.** Never use `SELECT *`, string-concatenated SQL, or runtime `ALTER TABLE` at startup. Use explicit column lists, `$1, $2` placeholders, and paired `golang-migrate` files (`*.up.sql` / `*.down.sql`).
- **Exposing raw errors or secrets in logs/responses.** Never send `err.Error()` from PostgreSQL/Redis to clients (return a generic `500` message and log the wrapped error via `zap`). Never interpolate tokens or passwords into `zap` message strings.

## Verification

Before finishing any Go change, run from repo root:

```bash
./verify.sh
```

For targeted iteration inside a service:

```bash
cd substreamedu-dictionary-service-go && go vet ./... && go test -race ./...
```

Linter rules are locked in `.golangci.yml` (`govet`, `errcheck`, `staticcheck`, `gosec`, `bodyclose`, `noctx`, `prealloc`, `revive`). Do not weaken them.

## References

- [references/http-gin.md](references/http-gin.md) — Gin handlers, `apperror` envelope, DTO validation, status codes, Prometheus path labels.
- [references/auth-security.md](references/auth-security.md) — JWT middleware, `Internal-Service-Key`, Redis token revocation, gateway rules.
- [references/data-pgx-outbox.md](references/data-pgx-outbox.md) — `pgxpool` sizing, owner-scoped queries, `23505` -> 409, cursor paging, Transactional Outbox, migrations.
- [references/production-resilience.md](references/production-resilience.md) — `zap`, OpenTelemetry, `/health` vs `/ready`, `gobreaker` + retry, worker pools, graceful `SIGTERM` shutdown.

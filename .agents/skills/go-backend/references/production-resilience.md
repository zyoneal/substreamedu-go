# Production, Observability & Resilience

## Structured logging (`zap`)

- Use `*zap.Logger` everywhere; `log.Println` and `fmt.Printf` are banned.
- Include `request_id`, `user_id`, `duration`, and `zap.Error(err)` as structured fields.
- Never format secrets or tokens into log messages.

## Health vs. readiness

- **Liveness** (`Liveness` handler): returns `200 {"status": "UP"}` immediately; **never** touches PostgreSQL or Redis (otherwise a transient DB hiccup triggers container restart loops).
- **Readiness** (`Readiness` handler): pings PostgreSQL (`db.Ping(ctx)`) and Redis (`rdb.Ping(ctx).Err()`), returning `503` if any hard dependency is down.
- Skip verbose access logs and OTel traces for health/actuator probe paths.

## External APIs: timeouts, circuit breakers & retries

- **Strict context timeouts**: LLM translation/enrichment calls use a `4.5s` timeout (`context.WithTimeout`).
- **Circuit breaker (`internal/resilience/breaker.go` — `sony/gobreaker`)**: wrap external AI and SubDL calls with `ExecuteWithFallback` so when error rate trips the breaker, the service degrades gracefully to deterministic/local fallbacks in <5ms.
- **Retries (`internal/resilience/retry.go`)**: only retry transient/idempotent errors with exponential backoff and respect `ctx.Done()`. Never retry `400`/`401`/`403`/`404`.

## Concurrency & worker pools

- **Zero leaked goroutines**: raw `go func() { ... }()` is banned. Every background loop (e.g. `OutboxProcessor.Start(ctx)`, Kafka consumer, cache refresher) must:
  1. Accept `ctx context.Context` and exit cleanly on `<-ctx.Done()`.
  2. Recover panics inside worker loops and log with `zap.Any("panic", r)`.
  3. Stop `time.NewTicker` with `defer ticker.Stop()`.
- **Bounded concurrency**: heavy tasks (YouTube clip generation, mass Anki exports, batch image downloads) must use a semaphore channel or worker pool (max 3 concurrent jobs) so CPU/memory stay inside container bounds (`256M–512M`).

## Graceful shutdown (`SIGTERM`)

Wire `signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)` in `cmd/server/main.go`:

1. Stop accepting new HTTP requests via `srv.Shutdown(shutdownCtx)` (e.g. `10s` timeout).
2. Cancel background worker contexts (`OutboxProcessor`, Kafka consumers) and `wg.Wait()` for in-flight jobs.
3. Flush OpenTelemetry tracer provider (`tp.Shutdown(shutdownCtx)`) and `logger.Sync()`.
4. Close Kafka writers/readers, Redis client, and `pgxpool.Pool`.

## Pre-merge verification

Run from repository root after the final edit:

```bash
./verify.sh
```

Ensure every new or changed test passes a **mutation check** (temporarily break the target behavior, confirm the test fails RED, restore, confirm GREEN).

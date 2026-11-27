# Persistence: pgxpool, Migrations & Transactional Outbox

## Connection pool bounds

PostgreSQL default `max_connections = 150`. With 5 Go services, each service must cap its pool:

```go
cfg, err := pgxpool.ParseConfig(databaseURL)
if err != nil {
	return nil, fmt.Errorf("parse db config: %w", err)
}
cfg.MaxConns = 25
cfg.MinConns = 5
cfg.MaxConnLifetime = 30 * time.Minute
cfg.MaxConnIdleTime = 5 * time.Minute
```

Total across 5 services: `5 * 25 = 125 < 150`.

## Query rules

- **Explicit columns only**: `SELECT id, word, translation, due_at FROM cards WHERE ...`. Never `SELECT *`.
- **Parameterized placeholders**: always `$1, $2, ...`. Never `fmt.Sprintf` user input into SQL.
- **Owner-scoped mutations**: filter by `user_id` in the `WHERE` clause (`UPDATE cards SET ... WHERE id = $1 AND user_id = $2`), not in Go after loading. Check `tag.RowsAffected() == 0` and return `apperror.ErrNotFound`.
- **Always close rows and check `rows.Err()`**:
  ```go
  rows, err := r.pool.Query(ctx, query, userID, limit)
  if err != nil {
      return nil, fmt.Errorf("query cards: %w", err)
  }
  defer rows.Close()

  cards := make([]model.Card, 0, limit) // satisfies prealloc
  for rows.Next() {
      var card model.Card
      if err := rows.Scan(&card.ID, &card.Word, &card.DueAt); err != nil {
          return nil, fmt.Errorf("scan card: %w", err)
      }
      cards = append(cards, card)
  }
  if err := rows.Err(); err != nil {
      return nil, fmt.Errorf("iterate cards: %w", err)
  }
  ```
- **Map unique violations (`23505`) to `409 Conflict`** instead of doing a racy `SELECT` before `INSERT`:
  ```go
  var pgErr *pgconn.PgError
  if errors.As(err, &pgErr) && pgErr.Code == "23505" {
      return apperror.New(http.StatusConflict, "Resource already exists")
  }
  ```
- **Cursor pagination** for large tables (`cards`, `review_log`): `WHERE user_id = $1 AND id > $2 ORDER BY id LIMIT $3` (fetch `limit + 1` to compute `hasMore`), avoiding `OFFSET` and `COUNT(*)`.
- **Timestamps in UTC**: use `TIMESTAMPTZ` in PostgreSQL and `time.Now().UTC()` in Go.
- **No binary blobs in PostgreSQL**: videos and audio clips live in `/var/www/shared_media`, never `BYTEA`.

## Short transactions & Transactional Outbox

- **Keep transactions DB-only**: never call an external HTTP API, LLM provider, or Kafka broker while holding a `pgx.Tx`.
- **Always `defer tx.Rollback(ctx)`** right after `pool.Begin(ctx)` (rolling back a committed tx is a safe no-op returning `pgx.ErrTxClosed`).
- **Cross-service events (`WordReviewedEvent`, `StreakUpdatedEvent`)**: insert into `outbox_events` inside the same `pgx.Tx` as the domain mutation. `OutboxProcessor` polls pending rows, publishes to Kafka with bounded retries (`resilience.Retry`), marks processed, and routes persistent failures to `DEAD_LETTER` rather than blocking the queue.

## Migrations (`golang-migrate/migrate/v4`)

- Every schema change requires paired files under `internal/repository/migrations/`:
  - `0000XX_<name>.up.sql`
  - `0000XX_<name>.down.sql`
- Never execute dynamic `ALTER TABLE` or runtime DDL strings in service code.
- Keep `down.sql` reversible and test both `up` and `down` against a clean DB.

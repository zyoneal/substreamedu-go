# HTTP & Gin Conventions

## Handler responsibilities

Handlers only:
1. Extract authenticated identity (`userID`) from Gin context (`c.Get("userId")`).
2. Bind and validate request DTO (`c.ShouldBindJSON`, `c.ShouldBindQuery`, path params).
3. Call one service method with `c.Request.Context()`.
4. Map `apperror.AppError` (or domain error) to the unified JSON envelope and `return`.

```go
func (h *DictionaryHandler) SaveWord(c *gin.Context) {
	userID, ok := middleware.UserIDFromContext(c)
	if !ok {
		respondError(c, apperror.ErrUnauthorized)
		return
	}

	var req dto.SaveWordRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		respondError(c, apperror.BadRequest("Invalid request payload"))
		return
	}

	card, err := h.svc.SaveWord(c.Request.Context(), userID, req)
	if err != nil {
		respondError(c, err)
		return
	}

	c.JSON(http.StatusCreated, card)
}
```

## Unified error envelope

Use `internal/apperror` so services stay decoupled from Gin and handlers never leak internal DB/network error strings:

```json
{
  "status": "error",
  "message": "Human-readable description of error",
  "code": "RESOURCE_NOT_FOUND",
  "timestamp": "2026-09-11T20:00:00Z"
}
```

- Check with `errors.As(err, &appErr)`.
- For unexpected errors (not `*apperror.AppError`), log the full wrapped error with `zap.Error(err)` + `request_id`, and return `500` with `"Internal server error"`.

## Status codes

- `200 OK` — reads (`GET`), updates (`PUT`/`PATCH`), and `POST` actions that do not create a new resource (sign-in, review submission, search).
- `201 Created` — `POST` creating a new entity.
- `204 No Content` — `DELETE` with no response body.
- `400 Bad Request` — malformed JSON, invalid UUID, failed validation.
- `401 Unauthorized` — missing/expired/revoked JWT or invalid credentials.
- `403 Forbidden` — authenticated user lacks permission or quota.
- `404 Not Found` — resource missing OR owned by another user (do not leak existence).
- `409 Conflict` — unique constraint violation (`23505`) or state conflict.
- `429 Too Many Requests` — rate limit exceeded (include `Retry-After` header).

## Validation & Gin pitfalls

- **Always `return` after `c.JSON` / `c.AbortWithStatusJSON`.** Gin continues executing the handler otherwise.
- **Route order**: register static paths (`/cards/stats`, `/cards/today`) before parameterized routes (`/cards/:id`).
- **Prometheus labels**: always use `c.FullPath()` (e.g., `/api/cards/:id`), never `c.Request.URL.Path` (which contains raw UUIDs and causes unbounded metric cardinality). For unmatched 404 routes where `c.FullPath() == ""`, label as `"unmatched"`.
- **Execution time ceiling**: no synchronous HTTP endpoint may block > `10s`. Offload batch embeddings, mass Anki exports (>500 cards), or video clipping to async jobs with polling/events.
- **Use `c.Request.Context()`**, never `context.Background()`, inside handlers so client disconnects cancel downstream DB queries and HTTP calls.

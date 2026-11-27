# Authentication & Security

## Non-negotiable invariants

1. **Mutations require verified JWT**: every `POST`, `PUT`, `PATCH`, `DELETE` endpoint across all services must enforce JWT verification middleware.
2. **Never trust caller-supplied identity**: extract `userId` strictly from the verified JWT context (`c.Get("userId")`), never from `?userId=...` or `X-User-Id`.
3. **Zero internal endpoints on public Gateway**: routes under `/*/internal/*` must be blocked at `substreamedu-gateway-go` ingress AND require a valid `Internal-Service-Key` header on the receiving service.

## Timing-safe secret & credential checks

Never compare `Internal-Service-Key`, webhook signatures, or OTP tokens with `==`:

```go
import "crypto/subtle"

func equalSecret(provided, expected string) bool {
	if len(expected) == 0 {
		return false
	}
	return subtle.ConstantTimeCompare([]byte(provided), []byte(expected)) == 1
}
```

For password/OTP verification:
- Do not short-circuit before hashing/comparing when a user email is not found (prevents user enumeration via response latency).
- Always return the same generic `401` message (`"Invalid credentials"`) for unknown email and wrong password.

## JWT verification & revocation

- Validate signing algorithm explicitly inside `jwt.Parse` (reject `alg: none` or unexpected algorithms):
  ```go
  if _, ok := token.Method.(*jwt.SigningMethodHMAC); !ok {
      return nil, fmt.Errorf("unexpected signing method: %v", token.Header["alg"])
  }
  ```
- Gateway checks Redis token blacklist (`revoked:jti:{id}`, TTL = remaining JWT expiry) before forwarding.
- **Long-lived streams (SSE / WebSocket)**: middleware only runs on connection open. Re-check revocation or tie the stream context to a cancellation signal when tokens are revoked.

## Inter-service calls

- Synchronous service-to-service HTTP calls (e.g. `dictionary -> iam` for usage quota) use internal Docker DNS (`http://iam-service:3002/...`) and attach `Internal-Service-Key` — never traverse the public gateway.
- Always pass `ctx` via `http.NewRequestWithContext(ctx, ...)` (`noctx` linter enforces this) and `defer resp.Body.Close()` (`bodyclose` enforces this).
- Never log `Authorization`, `Internal-Service-Key`, `JWT_SECRET`, or API keys (`DEEPSEEK_API_KEY`, `GROQ_API_KEY`, `GEMINI_API_KEY`, `TELEGRAM_BOT_TOKEN`).

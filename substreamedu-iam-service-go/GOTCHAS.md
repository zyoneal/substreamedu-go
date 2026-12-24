# GOTCHAS: substreamedu-iam-service-go

Read before editing this service (`:3002`, DB `sse_iam`). Keep `<= 2 KiB`.

- **Zero-Trust Auth & Claims**: Every mutating route reads `userId` strictly from verified JWT middleware (`c.Get("userId")`), never from query params or user-supplied headers. Keep JWT `sub` email sync intact (used by downstream services such as Learning Groups).
- **Internal Routes Isolation**: `/auth/internal/*` is for inter-service calls only (protected by `Internal-Service-Key` and blocked at Caddy ingress via `@blockedPaths -> 403`). Never expose internal user/quota endpoints publicly.
- **Token Revocation**: Revoked JWT identifiers are stored in Redis with `TTL = JWT expiry` and checked at `substreamedu-gateway-go`. Any change to JWT `jti` / claims format must stay backward-compatible with Gateway revocation lookup.
- **Quotas & Promo Codes**: Usage limit checks and promo redemptions are high-risk invariants — always pair changes with a failing RED test (or Mutation Check) and an isolated `/review-loop` pass.
- **Migrations & Statelessness**: Versioned `*.up.sql` / `*.down.sql` migrations only; no runtime `ALTER TABLE`. No cross-request in-memory state in Go globals/maps — persist shared state in PostgreSQL or Redis.
- **Secrets**: Never log or print login codes (OTP), `JWT_SECRET`, `INTERNAL_SERVICE_KEY`, or OAuth client secrets; direct `.env` reads are hook-blocked.

# Spec 217: A bad request does not close a service

## Problem

A guest could close the whole dictionary with a few requests: each one got a 500, and the gateway breaker then answered 503 to everyone for 30 seconds. `media-stats` did not check the role.

## Rules

- The gateway breaker opens only when a backend cannot be reached or drops the connection. Any response counts as alive, 5xx included: the upstreams are our own services, and a slow AI call must not close the dictionary.
- A client that leaves, sends a bad body or sends it slowly does not count. Every backend has longer server timeouts than the gateway (95 s), so a slow client fails at the gateway. The gateway does not buffer bodies: held uploads would exhaust its memory.
- The dictionary answers 400 for text that PostgreSQL cannot store, 404 for a missing record, 403 for a card of another user. 500 stays for its own faults. Not covered: word import and CSV export hide database errors behind 201 and 200.
- `GET /subtitles/admin/users/:userId/media-stats` needs `ADMIN` or `SYSTEM_ADMIN`.

## Allowed files

- `substreamedu-gateway-go/internal/proxy/**`
- `substreamedu-dictionary-service-go/internal/**`
- `substreamedu-media-service-go/internal/middleware/**`
- `substreamedu-media-service-go/internal/router/**`
- `substreamedu-iam-service-go/internal/handler/auth_handler.go`
- `substreamedu-iam-service-go/cmd/server/main.go`
- `substreamedu-notification-service-go/cmd/server/main.go`
- `context/api_specs/**`
- `context/feature_specs/217_bad_request_outage.md`

# Spec 217: A bad request does not close a service

## Problem

A guest could close the whole dictionary with a few requests: each one got a 500, and the gateway breaker then answered 503 to everyone for 30 seconds. `media-stats` did not check the role.

## Rules

- The gateway breaker opens only when a backend cannot be reached or drops the connection. Any response counts as alive, 5xx included: the upstreams are our own services, and a slow AI call must not close the dictionary.
- A client that leaves, sends a bad body or sends it slowly does not count. Every backend has longer server timeouts than the gateway (95 s), so a slow client fails at the gateway. The gateway does not buffer bodies: held uploads would exhaust its memory.
- The dictionary answers 400 for text that PostgreSQL cannot store, 404 for a missing record, 403 for a card of another user. 500 stays for its own faults.
- Word import answers 500 when the database fails. A word is saved with both cards or not at all, words saved before the failure stay, and a repeated import skips them. A row with bad text is skipped; if bad text leaves nothing to import, the answer is 400.
- Saving one word follows the same rule: both cards or an error. An update of a saved word that fails is an error too.
- CSV export answers with an error instead of an empty file.
- `GET /subtitles/admin/users/:userId/media-stats` needs `ADMIN` or `SYSTEM_ADMIN`.

## Allowed files

- `substreamedu-gateway-go/internal/proxy/**`
- `substreamedu-dictionary-service-go/internal/**`
- `substreamedu-media-service-go/internal/middleware/**`
- `substreamedu-media-service-go/internal/router/**`
- `substreamedu-iam-service-go/internal/handler/auth_handler.go`
- `substreamedu-iam-service-go/cmd/server/main.go`
- `substreamedu-notification-service-go/cmd/server/main.go`
- `substreamedu-frontend/src/components/DictionaryPage/components/DictionaryImportModal*.tsx`
- `context/api_specs/**`
- `context/feature_specs/217_bad_request_outage.md`

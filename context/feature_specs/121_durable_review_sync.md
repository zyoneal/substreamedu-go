# 121. P0-03 — durable flashcard review delivery

## Acceptance criteria

- A web rating (including each member of a sentence pair) has a stable UUID, rating, duration and expected card totalReviews. Persist the batch synchronously before sending or advancing. Separate account queues, tab snapshots and days. No raw vocabulary in the durable delivery queue. No silent success when browser storage fails.
- Wait for confirmation before advancing. Pause the next answer while one batch is unresolved. Show pending, offline/error, retry and conflict actions. Retry on reconnect or return to the learning screen. A failed batch may be replayed in full with original IDs. Preserve FSRS repeatInSession and checkpoint behavior. Restore repeats omitted from today’s deck via authenticated GET /item/:id/review-sync/:reviewId only if the receipt still matches the current version. Restore from server after interrupted sessions, without discarding queued answers. Only explicitly rejected/stale operations may be dismissed by the learner.
- Deploy migration 000014 and dictionary backend before the browser. The separate authenticated POST /item/:id/review-sync endpoint must never fall back to legacy /review2. The latter remains compatible with Telegram. Use only verified context identity. Exact replays return the same compact receipt. Same UUID with changed payload, or a stale version after another tab/device or Telegram answered, returns 409 without applying another review. Keep receipts for the lifetime of a card. Server acceptance time sets the scheduling day in the caller's timezone, including delayed delivery.
- One accepted operation updates FSRS once with one review_log row, one receipt and one Outbox event in the same PostgreSQL transaction. Test concurrent duplicates, lost response, rollback, cross-account isolation, partial batches, reload, offline, two tabs, date transition and stale answers. Include mutation checks and an isolated review. Validate on disposable PostgreSQL only.
- On rollback keep receipts and the sync endpoint until queues drain. Never downgrade or remove receipts with pending clients. A fresh learner session is required after switching accounts. No general offline content download or changes to FSRS mathematics.

## Allowed files

- `context/feature_specs/121_durable_review_sync.md`
- `docs/PRODUCT_ROADMAP.md`
- `context/api_specs/dictionary_service.yaml`
- `substreamedu-dictionary-service-go/internal/dto/dto.go`
- `substreamedu-dictionary-service-go/internal/router/router.go`
- `substreamedu-dictionary-service-go/internal/handler/review_sync.go`
- `substreamedu-dictionary-service-go/internal/handler/review_sync_test.go`
- `substreamedu-dictionary-service-go/internal/service/learning_service.go`
- `substreamedu-dictionary-service-go/internal/service/review_sync_test.go`
- `substreamedu-dictionary-service-go/internal/repository/dictionary_repository.go`
- `substreamedu-dictionary-service-go/internal/repository/review_receipt.go`
- `substreamedu-dictionary-service-go/internal/repository/migrations/000014_review_receipts.up.sql`
- `substreamedu-dictionary-service-go/internal/repository/migrations/000014_review_receipts.down.sql`
- `substreamedu-frontend/src/services/DictionaryService.ts`
- `substreamedu-frontend/src/services/reviewQueue.ts`
- `substreamedu-frontend/src/services/reviewQueue.test.ts`
- `substreamedu-frontend/src/components/LearningPage/hooks/useFlashcardsSession.ts`
- `substreamedu-frontend/src/components/LearningPage/hooks/useReviewSync.ts`
- `substreamedu-frontend/src/components/LearningPage/Flashcards.tsx`
- `substreamedu-frontend/src/components/LearningPage/Flashcards.test.tsx`
- `substreamedu-frontend/src/services/DictionaryService.test.ts`

# Recall, spaced retries and daily workload

Status: Implemented

## Context & Problem Statement
The SPA and dictionary currently disagree on the ten minute step. A saved reverse can starve, timer latency changes grades and the aggregate hides lapses. Keep two buttons, preserve existing due dates, pending answers, auth and outbox. Scope covers the dictionary, Telegram review consumer and SPA in this repository. No external services, new routes or account resets.

## Requirements & Architecture
A. A browser-only queue is quick to ship but cannot keep devices, limits or forecasts consistent and cannot calibrate against a reliable history.
B. Chosen. One deterministic PostgreSQL plan shared by today and stats, versioned sync receipts, optional response fields. Higher migration cost but testable on a disposable schema and independently recoverable after reload. Bound card payload at 50 and calibration at 200 recent first answers per direction. No external I/O inside review transactions. Use local dates for long intervals and UTC instants for retries. Link reverse to its exact primary. Apply new math on the next review only. Log delayed first attempts and measure day 7/30 from initial graduation. No inferred grade from speed. Calibrate only if a later sample improves. Sentence writing stays supplemental.

Dictionary first with paired migration 000017 then SPA and bot. The review2 response adds the same optional learningDue. Telegram must respect it and leave retries to the next /review, with prior fallback on older responses. Before {"repeatInSession":true} after {"repeatInSession":true,"learningDue":"2026-12-29T11:10:00Z"} (reviewId and totalReviews unchanged). Today and stats add optional nextLearningDue and nextProductionDate. Stats add direction counts and recall samples per horizon. Older responses keep prior client fallback. Return conflict on stale, premature or competing submissions. Retry the same operation ID on transport failure. Roll back SPA then service before down migration, which removes new measurement fields and links while retaining the learning history.

## Scheduling decisions
- Up to 50 prompts per deck. Reserve the first places for elapsed learning steps, then order unlocks and due reviews by date. Introduce up to 15 fresh words per local day, reducing the budget to half the remaining capacity when scheduled load exceeds 20. Count completed scheduled reviews and already introduced words across filters. Use the existing SRS_GATE_PRODUCTION_CARDS switch.
- First correct recognition schedules tomorrow. Earliest reverse is two calendar days after initial recognition success or one after reinforcement. A pending learning step reserves its pair. Each direction has its own first success date. Cap a crossing interval at day 7 or 30 without rewriting model stability. Record first delayed attempts on those exact days only. No retroactive milestone estimates for previously studied cards.
- Two-button recall ignores latency. Learn an interval multiplier of 0.8–1.2 per direction from 60–200 newest delayed observations. Choose on the older slice, require a log loss gain over 0.001 on the latest quarter (at least 20 observations). Store baseline recall and applied scale. The sample threshold and scale bounds are initial safeguards, subject to prospective validation.

## Acceptance Criteria
- Day one recognition only, day two reinforcement, reverse on next eligible study day even for infrequent learners. Pair isolation across sources, no same-day sibling hints, priority to overdue work, reduced daily introductions shared across filters, resume and subsequent sessions.
- TestReviewSyncPostgres exercises paired migrations, replay, early retry, day boundaries, plan and stats. A miss waits ten minutes, then appears once with or without local state. Dashboard and learning display next opportunity. UI recovers checkpoints and shows first attempts separately.
- Identical scheduling at 8000 and 8001 ms. Test full difficulty, lapse, calibration cold start and held-out sample, 7/30 day recall. Separate recognition and production progress. Typed practice and idle time never penalize recall.
- React tests cover deferred repeats, practice and resume. Run verify.sh, disposable PostgreSQL integration, local smoke and browser E2E, mutation and isolated review.

## Allowed files
- `context/feature_specs/231_cross_service_review_plan.md`
- `context/api_specs/dictionary_service.yaml`
- `context/progress_tracker.md`
- `context/archive/progress_tracker_history.md`
- `substreamedu-dictionary-service-go/internal/dto/dto.go`
- `substreamedu-dictionary-service-go/internal/model/models.go`
- `substreamedu-dictionary-service-go/internal/handler/dictionary_handler.go`
- `substreamedu-dictionary-service-go/internal/service/learning_service.go`
- `substreamedu-dictionary-service-go/internal/service/vocabulary_stats.go`
- `substreamedu-dictionary-service-go/internal/service/review_sync_test.go`
- `substreamedu-dictionary-service-go/internal/service/fsrs/*.go`
- `substreamedu-dictionary-service-go/internal/repository/migrations/000017_recall_plan.*.sql`
- `substreamedu-dictionary-service-go/internal/repository/dictionary*repository.go`
- `substreamedu-dictionary-service-go/internal/repository/group_repository.go`
- `substreamedu-dictionary-service-go/internal/repository/word_set_repository.go`
- `substreamedu-dictionary-service-go/internal/repository/review_*.go`
- `substreamedu-dictionary-service-go/internal/repository/adopted_words_test.go`
- `substreamedu-dictionary-service-go/internal/repository/new_card_queries_test.go`
- `substreamedu-frontend/src/components/LearningPage/**`
- `substreamedu-frontend/src/components/DictionaryPage/city/plan*.ts`
- `substreamedu-frontend/src/components/DashboardPage/**`
- `substreamedu-frontend/src/services/DictionaryService*.ts`
- `substreamedu-frontend/src/services/reviewQueue*.ts`
- `substreamedu-frontend/src/locales/practiceTranslations.ts`
- `substreamedu-dictionary-service-go/internal/repository/dictionary_stats_levels_test.go`
- `substreamedu-dictionary-service-go/internal/repository/due_filter_test.go`
- `substreamedu-frontend/src/locales/en.json`
- `substreamedu-frontend/src/locales/ru.json`
- `substreamedu-frontend/src/locales/uk.json`
- `substreamedu-notification-service-go/internal/bot/session.go`
- `substreamedu-notification-service-go/internal/bot/session_test.go`
- `substreamedu-notification-service-go/internal/bot/telegram.go`
- `substreamedu-notification-service-go/internal/dto/dto.go`
- `substreamedu-notification-service-go/internal/client/clients.go`
- `substreamedu-notification-service-go/internal/client/review_test.go`

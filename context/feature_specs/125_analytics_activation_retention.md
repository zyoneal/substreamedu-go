# 125. P0-04 — cohort activation, retention, and return analytics

## Acceptance criteria

- Define canonical v2 cohort metrics (`formulaVersion: "v2_cohort"`, `formulaCutoverAt: "2026-12-15T00:00:00Z"`) without merging pre-cutover rows into new series; report `legacyEventsExcluded`.
- Bind every registered funnel and retention stage to a single non-test account in `sse_user` and a single cohort period. Never divide guest-inclusive counts by signup events or query a non-existent `users` table.
- Separate attempts (`attempt`, `guest_blocked`, `failed`, `conflict`) from confirmed learning outcomes (`save_word` with `status: "success"`, `review_word` with `status: "success"`).
- Enforce Zero-Trust identity on `POST /auth/events`: extract `user_id` strictly from verified JWT via optional auth middleware; ignore client-supplied `userId` so guests never pollute `user_id`.
- Deduplicate events via `dedup_key` (partial unique index + `ON CONFLICT DO NOTHING`): at most one `signup` per `user_id`, deduplicated `eventId` and `review_word` receipts.
- Exclude test accounts (`sse_user.is_test = true`, `analytics_events.is_test = true`, or test email patterns) from all cohort and funnel calculations.
- Strip personal text and PII (`text`, `sentence`, `translation`, `email`, `context`, `resourceName`, `videoTitle`, `videoUrl`, `url`) on both frontend (`AnalyticsService`) and backend (`AnalyticsHandler` property allowlist).
- Return `isNewUser` and `createdAt` from IAM `Verify` and `GoogleAuth` responses and record canonical server-side `signup` on new user creation so logging in on a second device never emits a duplicate `signup` or resets registration dates.
- Emit confirmed `review_word` (`status: "success"`) after durable review sync confirmation in `useReviewSync` (and stop relying on client `localStorage` `return_d2` for retention).
- Compute server-side cohort metrics with client timezone offset (`tz_offset_min`) for local calendar day boundaries (midnight crossover):
  - `activation24h`: mature registered cohort (`created_at <= asOf - 24h`) with confirmed `save_word` within 24h of registration.
  - `firstFullCycle7d`: mature registered cohort (`created_at <= asOf - 7d`) with confirmed `save_word` within 7d followed by confirmed `review_word` on a later local calendar day within 7d.
  - `retentionD1`, `retentionD7`, `retentionD30`: mature registered cohort with a confirmed learning action (`save_word` or `review_word` with `status = 'success'`) on local calendar day +1, +7, +30 after registration (page opens excluded).
  - `weeklyActiveRecallUsers`: distinct non-test users in the last 7 days with a confirmed `review_word` on a later local calendar day than their confirmed `save_word`.
  - Any rate with a zero denominator returns `null` (`rate: nil`) and renders `"No data"` in `AdminDashboard` (never `0.0%`).
- Validate on disposable PostgreSQL against the reference cohort: 10 non-test registrations, 4 first confirmed saves, 2 first confirmed reviews on a later local day after save, plus 30 guest-only visitors, plus test accounts and duplicate events -> `activation24h = 40.0%`, `firstFullCycle7d = 20.0%`, `guestOnlyVisitors = 30`. Also verify guest without signup, guest after signup (no double-counted visitor), repeat login on another device, empty cohort (`null` rates), and midnight crossover in non-UTC timezones.
- Rollback: keep migration `000007` columns/indexes and accept legacy `return_d2` events; old clients remain compatible.

## Allowed files

- `context/feature_specs/125_analytics_activation_retention.md`
- `context/api_specs/iam_service.yaml`
- `docs/PRODUCT_ROADMAP.md`
- `substreamedu-iam-service-go/cmd/server/main.go`
- `substreamedu-iam-service-go/internal/dto/dto.go`
- `substreamedu-iam-service-go/internal/model/user.go`
- `substreamedu-iam-service-go/internal/model/analytics_event.go`
- `substreamedu-iam-service-go/internal/middleware/middleware.go`
- `substreamedu-iam-service-go/internal/router/router.go`
- `substreamedu-iam-service-go/internal/service/user_service.go`
- `substreamedu-iam-service-go/internal/service/auth_service.go`
- `substreamedu-iam-service-go/internal/handler/analytics_handler.go`
- `substreamedu-iam-service-go/internal/handler/analytics_handler_test.go`
- `substreamedu-iam-service-go/internal/repository/analytics_repository.go`
- `substreamedu-iam-service-go/internal/repository/analytics_repository_test.go`
- `substreamedu-iam-service-go/internal/repository/migrations/000007_analytics_v2_cohort.up.sql`
- `substreamedu-iam-service-go/internal/repository/migrations/000007_analytics_v2_cohort.down.sql`
- `substreamedu-frontend/src/services/AnalyticsService.ts`
- `substreamedu-frontend/src/services/AnalyticsService.test.ts`
- `substreamedu-frontend/src/services/AuthService.ts`
- `substreamedu-frontend/src/services/AdminService.ts`
- `substreamedu-frontend/src/hooks/useAuth.ts`
- `substreamedu-frontend/src/components/LoginPage/LoginPage.tsx`
- `substreamedu-frontend/src/components/LearningPage/hooks/useReviewSync.ts`
- `substreamedu-frontend/src/components/AdminDashboard/AdminDashboard.tsx`
- `substreamedu-frontend/src/components/AdminDashboard/AdminDashboard.test.tsx`

# Spec 112: Dashboard 7-Day FSRS Due Forecast (`upcomingDue` & `DueForecastChart`)

- **Status**: Completed
- **Author**: Antigravity (requested by user)
- **Date**: 2026-12-09
- **Design Contract**: [`DESIGN.md`](file:///Users/test/Desktop/substreamedu-go/DESIGN.md) ("Quiet Instrument")

## Context & Problem Statement

The authenticated Dashboard (`/dashboard`) shows today's due count (`sessionCards` / `dueToday`) and weekly streak consistency, but gives learners no visibility into their upcoming FSRS review load over the next 7 days. Additionally, `dashboardUtils.ts` still has a `0.45s` entrance spring exceeding the `DESIGN.md` §7 `250ms` motion ceiling.

## Goals & Non-Goals

### Goals
1. **Backend (`substreamedu-dictionary-service-go`)**:
   - Extend `dto.DictionaryStatsDto` backward-compatibly with `UpcomingDue []int64` (`json:"upcomingDue"`, 7 elements: index `0` = today's due count, indices `1..6` = scheduled FSRS review cards for `+1d..+6d` in the user's timezone).
   - Add `BucketUpcomingDueDates` (pure, timezone-aware helper) and `GetUpcomingDueForecast` in `internal/repository/dictionary_stats_repository.go` with unit tests in `internal/repository/upcoming_due_test.go`.
   - Wire `UpcomingDue` in `VocabularyService.GetDictionaryStats` and guest fallback in `DictionaryHandler.GetDictionaryStats`.
2. **Frontend (`substreamedu-frontend`)**:
   - Create a zero-dependency, tokenized SVG chart primitive `DueForecastChart` in `src/components/ui/` (strict `DESIGN.md` compliance: monochrome bars + single `--color-accent` for Today, `Geist Mono` `tabular-nums`, zero raw `#hex`, zero gradients, `≤ 200ms` motion, `prefers-reduced-motion`).
   - Integrate `DueForecastChart` into the Daily Review card on `DashboardPage` (`DashboardTelemetryCards.tsx`) with one level of containment.
   - Normalize `dashboardItemVariants` in `dashboardUtils.ts` from `0.45s` to `0.2s` (`<= 250ms`).
   - Add unit tests for `DueForecastChart` and `DashboardPage`.

### Non-Goals
- Adding third-party charting libraries (`recharts`, `ag-charts`, etc.).
- Changing database schema or adding new migrations.

## Verification Plan

1. `cd substreamedu-dictionary-service-go && go test -race ./internal/repository/... ./internal/service/... ./internal/handler/...`
2. `cd substreamedu-frontend && npx tsc --noEmit && CI=true npm test -- --watchAll=false`
3. `.harness/scripts/check-design-tokens.sh`
4. `ALLOW_PROTECTED_CHANGES=true ./verify.sh`

## Allowed files

- `context/feature_specs/112_dashboard_fsrs_due_forecast.md`
- `context/progress_tracker.md`
- `substreamedu-dictionary-service-go/internal/dto/dto.go`
- `substreamedu-dictionary-service-go/internal/handler/dictionary_handler.go`
- `substreamedu-dictionary-service-go/internal/repository/dictionary_stats_repository.go`
- `substreamedu-dictionary-service-go/internal/repository/upcoming_due_test.go`
- `substreamedu-dictionary-service-go/internal/service/vocabulary_stats.go`
- `substreamedu-frontend/src/components/ui/DueForecastChart.tsx`
- `substreamedu-frontend/src/components/ui/DueForecastChart.module.css`
- `substreamedu-frontend/src/components/ui/DueForecastChart.test.tsx`
- `substreamedu-frontend/src/components/ui/index.ts`
- `substreamedu-frontend/src/components/DashboardPage/dashboardUtils.ts`
- `substreamedu-frontend/src/components/DashboardPage/components/DashboardTelemetryCards.tsx`
- `substreamedu-frontend/src/components/DashboardPage/css/DashboardPage.module.css`
- `substreamedu-frontend/src/components/DashboardPage/DashboardPage.test.tsx`

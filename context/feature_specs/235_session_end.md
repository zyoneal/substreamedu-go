# 235 · What is left after a practice session

Status: Implemented

## Context & Problem Statement

A session holds at most 50 cards. After it `/learning` said «All cards have been studied!» or «Time for a break» even with more cards open today. While a forgotten word waited there was no button to go on, and the time did not say what it belonged to. An empty queue advised an extra session that does not exist.

## Requirements & Architecture

- `GET /srs/today` adds `remainingToday` (all cards the planner would open today for the same filter, new words within the daily budget) and `forgottenWords` (distinct word pairs waiting for a short step). Both come from the existing planning query.
- After the last answer the page asks again and shows the count, «Study more» only when cards are open, and how many forgotten words come back and when the first is ready.
- Counting on the client from the first response was rejected: other tabs, Telegram and matured retries change the queue.
- Intervals, the 50-card session and the daily new-word budget stay unchanged. No migration. Older servers: the page falls back to the number of returned cards and the previous time text. Roll back by reverting the code.

## Allowed files

- `context/feature_specs/235_session_end.md`
- `context/progress_tracker.md`
- `context/api_specs/dictionary_service.yaml`
- `substreamedu-dictionary-service-go/internal/dto/dto.go`
- `substreamedu-dictionary-service-go/internal/repository/review_plan.go`
- `substreamedu-dictionary-service-go/internal/repository/due_filter_test.go`
- `substreamedu-dictionary-service-go/internal/service/learning_service.go`
- `substreamedu-frontend/src/components/LearningPage/Flashcards.tsx`
- `substreamedu-frontend/src/components/LearningPage/Flashcards.test.tsx`
- `substreamedu-frontend/src/components/LearningPage/hooks/*.ts`
- `substreamedu-frontend/src/services/DictionaryService.ts`
- `substreamedu-frontend/src/locales/*`

## Acceptance Criteria

- 80 overdue cards return 50 and `remainingToday` 80; new words beyond the budget are not counted; both sides of a pair are one forgotten word.
- With cards left, the end screen shows the count and «Study more» opens other cards even while a forgotten word waits.
- With nothing left there is no «Study more» and no advice about an extra session. A failed count keeps the button.

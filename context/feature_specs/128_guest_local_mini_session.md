# 128. P0-07 — guest local mini-session without account queue calls

## Acceptance criteria

- Unauthenticated guests opening `/review-demo` or `/learning` receive a local mini-session (`GuestMiniSession`) instead of triggering authenticated account-queue API requests (`POST /srs/today/refresh`, `GET /srs/today`, or `/review-sync`).
- Build the local mini-session deck from the guest's highlighted/pending phrase (`GuestLimitService.getPendingSaveWord()`, placed first when present) plus curated context examples, deduplicated case-insensitively by phrase text.
- Clearly label the session as temporary browser-only storage (`sessionStorage`) until the learner signs in.
- Support reveal, self-rating (`Still learning` re-queues locally; `I remember` records recall), keyboard accessibility, and restart without dead ends.
- After the first successful recall (and upon completion), prompt the guest to save progress to an account with an explicit, duplicate-safe transfer rule: preserve any existing user-highlighted video phrase in `GuestLimitService` (do not overwrite it); if none exists, stage the first recalled card for post-login auto-save, which deduplicates server-side via `alreadyExists`.
- Logged-in users on `/learning` and `/review-demo` continue using the normal `Flashcards` + `ActivePractice` FSRS session unchanged.
- Rollback: removing the guest branch in `LearningPage.tsx` restores previous routing with no backend or schema changes required.

## Allowed files

- `context/feature_specs/128_guest_local_mini_session.md`
- `docs/PRODUCT_ROADMAP.md`
- `substreamedu-frontend/src/components/LearningPage/LearningPage.tsx`
- `substreamedu-frontend/src/components/LearningPage/utils/guestMiniSession.ts`
- `substreamedu-frontend/src/components/LearningPage/components/GuestMiniSession.tsx`
- `substreamedu-frontend/src/components/LearningPage/components/GuestMiniSession.test.tsx`

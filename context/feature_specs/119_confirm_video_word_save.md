# 119. Confirm personal video dictionary saves (P0-01)

Keep the optimistic highlight while the request is pending. Only a confirmed new
personal entry may emit a successful save event. Existing entries get a distinct
message. A guest prompt or manual dismissal must not mark onboarding completed.
Apply the same confirmation rule to the post-login draft. Roll back only the
provisional entry and preserve unrelated edits. Keep group saves independent.

Cover the P0-01 matrix in the roadmap with React Query integration tests and
pending-button checks. Leave timestamp recovery, SRS and API contracts unchanged.
Record the implementation and verification status in the roadmap.

## Allowed files

- `context/feature_specs/119_confirm_video_word_save.md`
- `docs/PRODUCT_ROADMAP.md`
- `substreamedu-frontend/src/components/VideoPage/hooks/useSubtitleTranslation.ts`
- `substreamedu-frontend/src/components/VideoPage/hooks/useVideoOnboarding.ts`
- `substreamedu-frontend/src/components/VideoPage/hooks/useVideoOnboarding.test.ts`
- `substreamedu-frontend/src/components/VideoPage/hooks/useVideoWordSave.test.tsx`
- `substreamedu-frontend/src/components/VideoPage/components/VideoPlayerHeader.test.tsx`
- `substreamedu-frontend/src/components/VideoPage/components/VideoTranslationPopover.test.tsx`
- `substreamedu-frontend/src/hooks/useDictionary.ts`
- `substreamedu-frontend/src/hooks/usePendingWordAutoSave.ts`
- `substreamedu-frontend/src/hooks/confirmWordSave.ts`

# QA 19.12.2026

## Acceptance criteria
1. Explain private Discussion drafts and submission lifetime.
2. Count assignments consistently on class cards.
3. Failed practice loads block stale ratings and offer retry with filters.
4. Distinguish recording, transcription and evaluation failures.
5. Count duplicates in pasted input separately.
6. Reopen import with fresh state.
7. Identify malformed row numbers before import.
8. Keep collection controls within 375px viewport.
9. Show Learning after first review.
10. Include escaped notes in both Anki directions.
11. Distinguish imported collections from songs.
12. Clear theme search upon entry.
13. Confirm collection and word deletion.
14. Request contextual tense and gender for subtitle verbs.
15. Follow theme cursors beyond 100 words.
16. Cancel interrupted swipes without rating.
17. Preserve possessive meaning in subtitle translations.

## Allowed files
- substreamedu-frontend/src/components/DictionaryPage/**
- substreamedu-frontend/src/components/LearningPage/**
- substreamedu-frontend/src/components/GroupsPage/**
- substreamedu-frontend/src/components/LessonPage/StudentLessonPage.tsx
- substreamedu-frontend/src/components/VideoPage/**
- substreamedu-frontend/src/components/ui/SwipeDeck*
- substreamedu-frontend/src/services/DictionaryService.ts
- substreamedu-dictionary-service-go/internal/service/**
- substreamedu-dictionary-service-go/internal/repository/group_repository.go
- substreamedu-dictionary-service-go/internal/handler/dictionary_categorization_handler.go
- context/feature_specs/158_qa_december.md
- substreamedu-frontend/src/services/DictionaryService.test.ts

# Типографика, ограничения AI-полей и защита вывода

## Критерии приёмки
1. Стили компонентов берут шрифт, насыщенность и размер из общих токенов, без собственных запасных шрифтов.
2. AI-запросы словаря с полями длиннее лимита отклоняются с кодом 400 до обращения к провайдеру.
3. Текст пользователя и субтитров в промптах перевода и темы CEFR помечен как недоверенный. Поддельные закрывающие теги удаляются.
4. Контекст карточки словаря и текст истории экранируются перед вставкой в HTML.
5. Пока сохраняется ответ на карточку, экран повторения не исчезает, а повторный ответ заблокирован.
6. Живые проверки промптов можно запускать локально через Ollama и повторять до 32 раз (`EVAL_RUNS`).

## Ограничения
- Схема базы и маршруты не меняются. Меняется только максимальная длина входных полей.
- Живые проверки запускаются вручную (`EVAL_LIVE=true`), в CI они пропускаются.
- Изменения отделены от спеки 161. Общая с ней только правка нестабильного теста `TeacherWorkspace.test.tsx`, в обеих ветках она одинаковая.

## Allowed files
- `substreamedu-dictionary-service-go/internal/dto/dto.go`
- `substreamedu-dictionary-service-go/internal/handler/dictionary_ai_security_test.go`
- `substreamedu-dictionary-service-go/internal/service/ai_prompts.go`
- `substreamedu-dictionary-service-go/internal/service/ai_security_eval_test.go`
- `substreamedu-dictionary-service-go/internal/service/eval_runner_test.go`
- `substreamedu-frontend/GOTCHAS.md`
- `substreamedu-frontend/src/components/AdminDashboard/css/AdminDashboard.module.css`
- `substreamedu-frontend/src/components/AdminDashboard/css/UserTable.module.css`
- `substreamedu-frontend/src/components/BooksPage/css/BookReader.module.css`
- `substreamedu-frontend/src/components/BooksPage/css/BooksCatalog.module.css`
- `substreamedu-frontend/src/components/DashboardPage/components/StreakShareModal.module.css`
- `substreamedu-frontend/src/components/DashboardPage/css/DashboardPage.module.css`
- `substreamedu-frontend/src/components/DesignSystemPage/DesignSystemPage.module.css`
- `substreamedu-frontend/src/components/DictionaryItemsPage/useDictionaryItemsSession.test.ts`
- `substreamedu-frontend/src/components/DictionaryItemsPage/useDictionaryItemsSession.ts`
- `substreamedu-frontend/src/components/Header.module.css`
- `substreamedu-frontend/src/components/HomePage/HomeExplore.module.css`
- `substreamedu-frontend/src/components/HomePage/HomePage.module.css`
- `substreamedu-frontend/src/components/LearningPage/ActivePractice.module.css`
- `substreamedu-frontend/src/components/LearningPage/Flashcard.module.css`
- `substreamedu-frontend/src/components/LearningPage/Flashcards.module.css`
- `substreamedu-frontend/src/components/LearningPage/Flashcards.test.tsx`
- `substreamedu-frontend/src/components/LearningPage/Flashcards.tsx`
- `substreamedu-frontend/src/components/LearningPage/components/SentencePairWorkspace.module.css`
- `substreamedu-frontend/src/components/LearningPage/components/VoiceRecallWorkspace.module.css`
- `substreamedu-frontend/src/components/LearningPage/utils/storyHighlightUtils.test.ts`
- `substreamedu-frontend/src/components/LearningPage/utils/storyHighlightUtils.ts`
- `substreamedu-frontend/src/components/LessonPage/StudentLessonPage.module.css`
- `substreamedu-frontend/src/components/LoginPage/css/Login.module.css`
- `substreamedu-frontend/src/components/LoginPage/css/LoginPage.module.css`
- `substreamedu-frontend/src/components/PremiumLimitModal.module.css`
- `substreamedu-frontend/src/components/SongsPage/SongSearchBar.module.css`
- `substreamedu-frontend/src/components/SongsPage/SongSearchResults.module.css`
- `substreamedu-frontend/src/components/Subscribe/styles/layout.module.css`
- `substreamedu-frontend/src/components/SubtitleViewer/css/SubtitleViewer.module.css`
- `substreamedu-frontend/src/components/SubtitlesPage/css/SubtitlesPage.module.css`
- `substreamedu-frontend/src/components/TelegramBotPage/css/TelegramBotPage.module.css`
- `substreamedu-frontend/src/components/TextPasteHighlighter/TextPasteHighlighter.module.css`
- `substreamedu-frontend/src/components/TextPasteHighlighter/TextPasteHighlighter.tsx`
- `substreamedu-frontend/src/components/TiktokPage/css/TiktokPage.module.css`
- `substreamedu-frontend/src/components/VideoPage/components/FilmSelectionModal.module.css`
- `substreamedu-frontend/src/components/VideoPage/components/GrammarSpotlightModal.module.css`
- `substreamedu-frontend/src/components/VideoPage/components/OnboardingGuideBar.module.css`
- `substreamedu-frontend/src/components/VideoPage/components/QuickStartVideoPicks.module.css`
- `substreamedu-frontend/src/components/VideoPage/components/RecommendedChannels.module.css`
- `substreamedu-frontend/src/components/VideoPage/components/ReelGeneratorModal.module.css`
- `substreamedu-frontend/src/components/VideoPage/components/SubtitleSearchModal.module.css`
- `substreamedu-frontend/src/components/VideoPage/components/VideoGrammarIndexModal.module.css`
- `substreamedu-frontend/src/components/VideoPage/css/VideoPlayerPopover.module.css`
- `substreamedu-frontend/src/components/shared/MobileHint.module.css`
- `substreamedu-frontend/src/components/shared/SearchableSelect.module.css`
- `substreamedu-frontend/src/components/ui/CopyButton.module.css`
- `substreamedu-frontend/src/components/ui/DueForecastChart.module.css`
- `substreamedu-frontend/src/components/ui/DynamicText.module.css`
- `substreamedu-frontend/src/components/ui/EmptyState.module.css`
- `substreamedu-frontend/src/components/ui/ExpandCard.module.css`
- `substreamedu-frontend/src/components/ui/FileDropZone.module.css`
- `substreamedu-frontend/src/components/ui/FocusModeToggle.module.css`
- `substreamedu-frontend/src/components/ui/PaginationDots.module.css`
- `substreamedu-frontend/src/components/ui/SegmentedControl.module.css`
- `substreamedu-frontend/src/components/ui/StorageMeter.module.css`
- `substreamedu-frontend/src/components/ui/SwipeDeck.module.css`
- `substreamedu-frontend/src/components/ui/SwipeDeck.tsx`
- `substreamedu-frontend/src/components/ui/ToggleSwitch.module.css`
- `substreamedu-frontend/src/components/ui/modal.tsx`
- `substreamedu-frontend/src/index.css`
- `substreamedu-frontend/src/components/LessonPage/TeacherWorkspace.test.tsx`

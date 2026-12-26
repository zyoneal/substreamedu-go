# Регрессии загрузки и визуальные проверки

Проверить повторный импорт книги после отказа хранилища, очистку поиска
и показ нового файла после загрузки книги и субтитров. Проверить состояние Premium после изменения прав.
Обновлённые компоненты уже используют токены темы и aria-pressed для выбора перевода.
Проверки — покрытие изменённых строк, verify.sh, smoke и e2e.

## Allowed files
- `context/feature_specs/upload-regressions.md`
- `substreamedu-frontend/src/components/BooksPage/BooksCatalogPage.test.tsx`
- `substreamedu-frontend/src/components/SubtitlesPage/SubtitlesPage.test.tsx`
- `substreamedu-frontend/src/components/VideoPage/VideoPage.test.tsx`
- `substreamedu-frontend/src/components/VideoPage/components/SubtitleOverlay.test.tsx`
- `substreamedu-frontend/src/components/AdminDashboard/AdminDashboard.test.tsx`

## Изоляция тестов
Подменить запросы метаданных и аналитики в тестах плеера, проверить Jest с --detectOpenHandles.

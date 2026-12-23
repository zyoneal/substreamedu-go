# Первый урок и исходная воронка

Зафиксировать локальный срез до проверок. Для каждого запроса в личный словарь учитывать попытку, ошибку или подтверждённое создание записи. Дубликаты не увеличивают число созданных слов. Отдельно учитывать гостевой черновик. Не передавать текст в аналитику.

Проверить отложенный ответ, повторный клик, неверный ответ, повтор после ошибки и вход гостя. Пройти демо в браузере и запустить verify.sh с E2E.

## Allowed files

- `docs/PRODUCT_ROADMAP.md`
- `context/feature_specs/132_first_lesson_baseline.md`
- `substreamedu-frontend/src/services/PersonalWordService.ts`
- `substreamedu-frontend/src/hooks/confirmWordSave.ts`
- `substreamedu-frontend/src/hooks/useDictionary.ts`
- `substreamedu-frontend/src/hooks/usePendingWordAutoSave.ts`
- `substreamedu-frontend/src/components/VideoPage/hooks/useSubtitleTranslation.ts`
- `substreamedu-frontend/src/components/VideoPage/hooks/useVideoWordSave.test.tsx`
- `substreamedu-frontend/src/components/LessonPage/StudentLessonPage.tsx`
- `substreamedu-frontend/src/components/LessonPage/StudentLessonPage.test.tsx`

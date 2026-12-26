# Каталоги и вводные экраны

Сократить путь к загрузке книги и субтитров. На ширине 390 и 1440 пикселей действия должны помещаться на экране. Сохранять фильтр уровня в URL. Различать отсутствие файлов, отсутствие совпадений, ошибку и загрузку. Сохранить локальное хранение книг и текущие API. Сократить пояснения на главной и экране тарифов.

Проверки — тесты компонентов, verify.sh, smoke, e2e и просмотр в Chrome.

## Allowed files
- `context/feature_specs/deslop-ui.md`
- `.agents/skills/deslop-ui/SKILL.md`
- `skills-lock.json`
- `substreamedu-frontend/src/components/BooksPage/BooksCatalogPage*.tsx`
- `substreamedu-frontend/src/components/BooksPage/components/BookContinueDesk.tsx`
- `substreamedu-frontend/src/components/BooksPage/css/BooksCatalog.module.css`
- `substreamedu-frontend/src/components/SubtitlesPage/SubtitlesPage*.tsx`
- `substreamedu-frontend/src/components/SubtitlesPage/css/SubtitlesPage.module.css`
- `substreamedu-frontend/src/components/HomePage/HomeScene.tsx`
- `substreamedu-frontend/src/components/HomePage/HomeExplore.tsx`
- `substreamedu-frontend/src/components/Subscribe/SubscribePage.tsx`
- `substreamedu-frontend/src/components/Subscribe/styles/layout.module.css`
- `substreamedu-frontend/src/locales/homeTranslations.ts`
- `substreamedu-frontend/src/locales/en.json`
- `substreamedu-frontend/src/locales/ru.json`
- `substreamedu-frontend/src/locales/uk.json`
- `substreamedu-frontend/src/components/BooksPage/components/BookFolioCard.tsx`
- `substreamedu-frontend/src/components/VideoPage/hooks/useVideoWordSave.test.tsx`

## Дополнительная проверка
Дождаться отрисовки предварительного выделения до ответа сервера в тесте плеера. Код плеера не меняется.

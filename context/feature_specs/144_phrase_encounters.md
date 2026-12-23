# P1-06. Выбор выражения и история сохранений

При выделении одного английского слова в видео, книге, тексте, песне или субтитрах предложить содержащее его выражение. Сохранить исходное выделение как отдельный вариант. Запрашивать новый перевод только при явном переключении. Не менять источник и предложение. Исключить подстроки, разрывы пунктуацией, неоднозначные повторы и объединение имён. Проверить put up with и формы глаголов.

История загружается по запросу вошедшего пользователя. GET /api/dictionary/resources/items/encounters?term=… возвращает в data до 20 последних сохранённых примеров с точным совпадением написания, включая регистр. Только карточки узнавания текущего пользователя. Для каждого источника показать дату создания карточки, текущий контекст и перевод. Не объединять значения. Повторное сохранение в тот же источник по-прежнему обновляет пример. Журнал всех просмотров не ведётся.

## Allowed files

- `context/feature_specs/144_phrase_encounters.md`
- `docs/PRODUCT_ROADMAP.md`
- `substreamedu-dictionary-service-go/internal/router/router.go`
- `substreamedu-dictionary-service-go/internal/router/router_test.go`
- `substreamedu-dictionary-service-go/internal/*/encounters*.go`
- `substreamedu-frontend/src/components/shared/*`
- `substreamedu-frontend/src/components/VideoPage/hooks/useSubtitleTranslation.ts`
- `substreamedu-frontend/src/components/VideoPage/components/TranslationOptionsGrid.tsx`
- `substreamedu-frontend/src/components/BooksPage/components/BookContent.tsx`
- `substreamedu-frontend/src/components/SubtitleViewer/SubtitleViewer.tsx`
- `substreamedu-frontend/src/components/SongsPage/SongSearchPlayer.tsx`
- `substreamedu-frontend/src/components/TextPasteHighlighter/TextPasteHighlighter.tsx`
- `substreamedu-frontend/src/services/DictionaryService.ts`
- `substreamedu-frontend/src/locales/homeTranslations.ts`

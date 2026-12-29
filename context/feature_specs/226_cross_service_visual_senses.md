# Иллюстрации и переключение значений

## Решение
Словарный сервис и React в одном репозитории. Сохраняем один POST /api/dictionary/translation/prod. Повторный перевод по клику расходовал бы лимит и снова тянул бы к смыслу исходной реплики. Поэтому модель в одном ответе даёт разные значения с собственными определениями и планами поиска. Для основного значения и максимум двух других ищем параллельно с общим лимитом времени. Ошибка картинок не ломает перевод.

## Контракт и совместимость
Изменение ответа описано в context/api_specs/dictionary_service.yaml. Пример data до изменения
```json
{"translation":"берег","definition":"Land beside a river.","imageUrl":"","other_meanings":["банк"]}
```
После изменения
```json
{"translation":"берег","definition":"Land beside a river.","imageUrl":"","other_meanings":["банк"],"senses":[{"text":"банк","definition":"A place where people keep or borrow money.","imageUrl":""}]}
```
Сначала выкатить dictionary, затем frontend. Старый клиент читает other_meanings и visual_keyword. Новый понимает также прежний формат и убирает прежнюю иллюстрацию и определение при выборе иного смысла. Запросы, Gateway, IAM, схема БД и события без изменений.

## Приёмка
- Модель предлагает английский запрос из 1–5 слов, тип картинки, уточнения и исключения либо null. Нет поиска по исходному слову при отсутствии плана. Сохраняем SafeSearch. Отбор из 12 кандидатов по тегам, форме кадра, релевантности и шуму. Лучше пусто, чем слабое совпадение. Кеш выдачи Pixabay на 24 часа в Redis. Проверить бюджет, сбой провайдера и устаревшие ответы.
- При выборе другого смысла, возврате и сохранении согласованы перевод, определение и иллюстрация во всех пяти местах. Синоним того же смысла сохраняет определение и изображение. Удалённая картинка не возвращается при переключении. При повторном сохранении нового смысла не оставлять старые данные и защититься от запоздавшей загрузки.
- Проверить на bank, hair, run a test, take off и although. Тесты с имитацией API, проверка подменой, изолированное ревью, verify.sh, smoke и браузер.

## Allowed files
- `context/feature_specs/226_cross_service_visual_senses.md`
- `context/api_specs/dictionary_service.yaml`
- `context/progress_tracker.md`
- `substreamedu-dictionary-service-go/cmd/server/main.go`
- `substreamedu-dictionary-service-go/internal/dto/dto.go`
- `substreamedu-dictionary-service-go/internal/handler/dictionary_translation_handler*.go`
- `substreamedu-dictionary-service-go/internal/service/ai_prompts*.go`
- `substreamedu-dictionary-service-go/internal/service/ai_service.go`
- `substreamedu-dictionary-service-go/internal/service/noun_project_service*.go`
- `substreamedu-dictionary-service-go/internal/service/visual*.go`
- `substreamedu-dictionary-service-go/internal/service/vocabulary_service.go`
- `substreamedu-dictionary-service-go/internal/service/vocabulary_image_downloader.go`
- `substreamedu-dictionary-service-go/internal/repository/dictionary_repository.go`
- `substreamedu-dictionary-service-go/internal/repository/visual*.go`
- `substreamedu-frontend/src/services/SubtitleService.ts`
- `substreamedu-frontend/src/components/shared/translationPopover.logic*.ts`
- `substreamedu-frontend/src/components/shared/TranslationPopover*.tsx`
- `substreamedu-frontend/src/components/shared/TranslationSheet*.tsx`
- `substreamedu-frontend/src/components/VideoPage/types.ts`
- `substreamedu-frontend/src/components/VideoPage/hooks/useSubtitleTranslation*.ts`
- `substreamedu-frontend/src/components/BooksPage/components/BookContent*.tsx`
- `substreamedu-frontend/src/components/TextPasteHighlighter/useWordTranslation*.ts`
- `substreamedu-frontend/src/components/SongsPage/SongSearchPlayer*.tsx`
- `substreamedu-frontend/src/components/SubtitleViewer/SubtitleViewer*.tsx`
- `substreamedu-dictionary-service-go/internal/repository/word_edit_test.go`

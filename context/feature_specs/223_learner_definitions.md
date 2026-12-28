# Учебные определения для перевода в контексте

## Задача
По выделению и соседним репликам выбрать одно значение. Ученик должен понять его по определению на изучаемом языке, даже если закрыть перевод и субтитры. Различать одну волосину и волосы на голове, действие и переносное значение, идиому и буквальный смысл.

## Решение
Одно увеличение лимита оставляет образец из двух синонимов. Заменить правила и образцы вместе. В текущем поле `definition` давать простое самостоятельное объяснение для слова или выражения и пересказ для предложения. Картинка должна соответствовать выбранному смыслу. Обновить версию кеша. Сохранить API, форму слова и ранее сохранённые карточки.

В компактном режиме карточки уменьшить отступы и картинку, чтобы определение одной волосины оставалось на первой странице даже при 360 × 640. Сохранить размер шрифта, кнопок и постраничный показ длинных блоков.

## Проверки
Проверить промпт для разных языков и режимов, бюджет токенов и разбор полей ответа. В наборе оценок различать контексты для hair и проверять run a test. Проверить выдачу локального сервиса и читаемость карточки.

## Allowed files
- `context/feature_specs/223_learner_definitions.md`
- `context/progress_tracker.md`
- `context/archive/progress_tracker_history.md`
- `substreamedu-dictionary-service-go/internal/service/ai_prompts.go`
- `substreamedu-dictionary-service-go/internal/service/ai_service.go`
- `substreamedu-dictionary-service-go/internal/service/ai_prompts_test.go`
- `substreamedu-dictionary-service-go/internal/service/ai_service_prompt_test.go`
- `substreamedu-dictionary-service-go/internal/service/eval_runner_test.go`
- `substreamedu-dictionary-service-go/internal/service/testdata/evals/translation_eval.json`
- `substreamedu-frontend/src/components/shared/TranslationPopover.module.css`

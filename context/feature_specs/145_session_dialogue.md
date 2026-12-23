# P1-07. От диалога к самостоятельному предложению

После завершения карточек предложить короткое упражнение со словом занятия. Дать выбрать слово, показать исходную сцену при наличии и реплику собеседника на изучаемом языке. Проверить ответ в контексте и показать реакцию собеседника. На втором шаге скрыть пример и слово, дать подсказку по запросу и попросить новое предложение. Оба ответа можно исправить. При сбое оставить черновик без оценки. Возврат к завершённому занятию без повторной отправки оценок и изменений расписания. Не сохранять ответы в хранилище браузера.

## Контракт

POST /api/dictionary/practice/evaluate-sentence получает необязательный practiceStep (dialogue или independent), одну цель words с исходным контекстом, sentence, learningLanguage, fluentLanguage и partnerLine для диалога. В режиме dialogue ответ дополнен partner_reply на изучаемом языке. Объяснение на языке интерфейса. При недоступности или неполном ответе модели новый режим возвращает ошибку без механической оценки. Обычные запросы сохраняют прежнее поведение.

## Приёмка

Проверить обе фазы, корректировку, повтор запроса, скрытие подсказки, возврат к итогам, локализации и телефон. Для пилота с согласия участников преподаватель независимо проверяет уместность слова, грамматику и точность исправлений на одних и тех же ответах. Отдельно через 24–48 часов попросить составить пример по значению без показа исходной фразы. Зафиксировать долю самостоятельных ответов с верным смыслом, отделив попытки с подсказкой. Не считать пилот проведённым по результатам автоматических тестов.

## Allowed files

- `context/feature_specs/145_session_dialogue.md`
- `docs/PRODUCT_ROADMAP.md`
- `substreamedu-dictionary-service-go/internal/dto/dto.go`
- `substreamedu-dictionary-service-go/internal/handler/dictionary_ai_handler.go`
- `substreamedu-dictionary-service-go/internal/service/ai_service.go`
- `substreamedu-dictionary-service-go/internal/service/session_dialogue_test.go`
- `substreamedu-frontend/src/components/LearningPage/Flashcards.tsx`
- `substreamedu-frontend/src/components/LearningPage/Flashcards.test.tsx`
- `substreamedu-frontend/src/components/LearningPage/components/SessionDialogue*`
- `substreamedu-frontend/src/components/LearningPage/utils/sessionDialogue.ts`
- `substreamedu-frontend/src/services/DictionaryService.ts`
- `substreamedu-frontend/src/locales/homeTranslations.ts`

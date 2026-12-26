# Удаление устного упражнения

Убрать вкладку «Уголос» из /learning, запись микрофона, отправку звука,
локализацию, флаг, обработчик, клиент распознавания и отдельные лимиты.
Сохранить карточки, письменные задания, озвучку, общие квоты и FSRS.

## Изменение контракта
Удаляется POST /api/dictionary/practice/voice-evaluate. Ранее multipart с audio
и words возвращал, например, `{"status":"success","data":{"transcript":"We met the deadline."}}`.
Замены для записи нет. После обновления маршрут отсутствует, JSON-запрос
получает 404, multipart может быть отклонён общей проверкой типа содержимого.
POST /api/dictionary/practice/evaluate-sentence сохраняет формат JSON.
Сначала обновить SPA, затем dictionary и gateway. Старым вкладкам требуется
перезагрузка. Откат — предыдущие сборки сервисов и SPA. Миграций нет.

## Проверки
Проверить отсутствие вкладки и маршрута, единый предел 1 МиБ в шлюзе,
отклонение multipart письменным маршрутом, текущие тесты, smoke и e2e.

## Allowed files
- `context/feature_specs/remove-spoken-practice.md`
- `context/api_specs/dictionary_service.yaml`
- `docs/PRODUCT_ROADMAP.md`
- `docs/STABILIZATION_PLAN.md`
- `substreamedu-dictionary-service-go/internal/client/stt_client*.go`
- `substreamedu-dictionary-service-go/internal/dto/dto.go`
- `substreamedu-dictionary-service-go/internal/handler/dictionary_ai_handler.go`
- `substreamedu-dictionary-service-go/internal/handler/dictionary_handler_test.go`
- `substreamedu-dictionary-service-go/internal/middleware/middleware.go`
- `substreamedu-dictionary-service-go/internal/router/router*.go`
- `substreamedu-dictionary-service-go/internal/service/ai_service.go`
- `substreamedu-gateway-go/internal/middleware/bodylimit*.go`
- `substreamedu-frontend/src/components/LearningPage/Flashcards*.tsx`
- `substreamedu-frontend/src/components/LearningPage/components/VoiceRecallWorkspace.*`
- `substreamedu-frontend/src/components/LearningPage/hooks/useVoiceRecorder*.ts`
- `substreamedu-frontend/src/constants/featureFlags.ts`
- `substreamedu-frontend/src/locales/knownMessages.ts`
- `substreamedu-frontend/src/locales/practiceTranslations.ts`
- `substreamedu-frontend/src/locales/uk.json`
- `substreamedu-frontend/src/locales/ru.json`
- `substreamedu-frontend/src/services/DictionaryService*.ts`

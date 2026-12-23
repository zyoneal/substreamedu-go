# Восстановление видеоуроков

Обновить модели Groq и Gemini в существующей цепочке провайдеров сервиса словаря. Проверить их раздельно на публичном тестовом тексте без вывода секретов. Внешний API и хранение уроков не меняются.

Один дополнительный проход после частичного ответа для видео с содержательными репликами. Запрашивать только пустые разделы словаря, вопросов и грамматики. Повторно проверять их по исходным субтитрам и сохранять исходные подтверждённые разделы. При сбое сохранять черновик. Общий лимит 9,5 с. Не перезапрашивать завершённый урок.

Задавать по уровню разные учебные задачи, сложность слов и обсуждений. Не подставлять уровень ученика как сложность каждого слова. Проверить A2, B1 и C1 на прежних трёх открытых видео. Зафиксировать полноту, время и ограничения сравнения.

## Allowed files

- `context/feature_specs/149_lesson_recovery.md`
- `docs/LESSON_STUDIO_LIVE_EVAL.md`
- `substreamedu-dictionary-service-go/internal/service/ai_provider_client.go`
- `substreamedu-dictionary-service-go/internal/service/ai_service.go`
- `substreamedu-dictionary-service-go/internal/service/ai_lesson_generator.go`
- `substreamedu-dictionary-service-go/internal/service/lesson_recovery*.go`

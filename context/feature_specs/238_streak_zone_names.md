# 238 · Серия при старом имени часового пояса

Браузер присылает `Europe/Kiev`, а в образе PostgreSQL на сервере есть только
`Europe/Kyiv`. Запрос дат падал, ошибка скрывалась, и дашборд показывал серию 0
и пустую неделю при сохранённых ответах.

## Решение

SQL отдаёт четверти часа, в которых были ответы, а календарный день находит Go:
он знает и старые имена. Сдвиг любого современного пояса кратен 15 минутам.
Ошибка запроса пишется в лог, такой ответ не кешируется. Отклонено: таблица
замены имён, потому что её нужно обновлять вслед за tzdata. Контракт API, схема
и данные не меняются. Откат: вернуть код.

## Allowed files

- `context/feature_specs/238_streak_zone_names.md`
- `substreamedu-dictionary-service-go/internal/repository/dictionary_stats_repository.go`
- `substreamedu-dictionary-service-go/internal/service/vocabulary_stats.go`
- `substreamedu-dictionary-service-go/internal/service/review_sync_test.go`
- `substreamedu-dictionary-service-go/internal/service/streak_postgres_test.go`

## Приёмка

- Пояс, которого нет в PostgreSQL, даёт верные серию, «сегодня» и неделю, в том
  числе на границе суток и при сдвиге +5:45.
- Ошибка чтения дат видна в логе сервиса.

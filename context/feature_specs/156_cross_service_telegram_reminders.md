# P1-09. Персональные напоминания

Вместо автоматического запуска сессии в 09:00 подписка только по выбору привязанного ученика в личном чате. /reminders показывает настройки, /reminders 18:30 Europe/Kyiv all задаёт время IANA и режим all, cards или homework, /reminders off отключает. Веб-страница объясняет включение. Сводка показывает локальное время, источник карточек и ближайшее несданное задание с дедлайном при наличии. Кнопки проверки и переноса на час. Повторно читать актуальные задания и карточки, не запускать устаревшую сессию. Старая кнопка не меняет новые настройки. После смены аккаунта подписка сбрасывается. Без отправок в реальные чаты при проверке.

Notification использует существующие GET /dictionary/srs/today с X-Timezone и GET /dictionary/me/assignments по внутренней аутентификации. Контракт Dictionary до и после одинаковый, например {"status":"success","data":[{"id":"…","title":"Lesson","groupName":"Group","dueAt":null,"shareToken":"…"}]}. Новых событий, API или изменений в других Go-сервисах нет. Сначала миграция notification 3 и бот, затем веб. При сбоях источника не объявлять работу завершённой. При откате остановить планировщик, не возвращать массовую рассылку.

Проверки: DST, таймзоны, повтор и устаревшие кнопки, завершение в вебе, пустая очередь, ошибка API, повторный запуск, изоляция, opt-out, up/down на временной БД. Локальная сборка, smoke и E2E.

## Allowed files
- context/feature_specs/156_cross_service_telegram_reminders.md
- docs/PRODUCT_ROADMAP.md
- substreamedu-notification-service-go/internal/bot/telegram.go
- substreamedu-notification-service-go/internal/bot/reminders.go
- substreamedu-notification-service-go/internal/bot/reminders_test.go
- substreamedu-notification-service-go/internal/repository/telegram_repository.go
- substreamedu-notification-service-go/internal/repository/reminders.go
- substreamedu-notification-service-go/internal/repository/reminders_test.go
- substreamedu-notification-service-go/internal/repository/migrations/000003_reminders.up.sql
- substreamedu-notification-service-go/internal/repository/migrations/000003_reminders.down.sql
- substreamedu-notification-service-go/internal/client/clients.go
- substreamedu-notification-service-go/internal/client/reminders_test.go
- substreamedu-notification-service-go/internal/service/bot_service.go
- substreamedu-frontend/src/components/TelegramBotPage/TelegramBotPage.tsx
- substreamedu-frontend/src/components/TelegramBotPage/TelegramBotPage.test.tsx
- substreamedu-frontend/src/components/TelegramBotPage/css/TelegramBotPage.module.css
- substreamedu-frontend/src/locales/en.json

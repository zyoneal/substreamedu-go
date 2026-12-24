# Исправления безопасности, отката и расписания повторений

## Критерии приёмки
1. Spotify удалён из фронтенда, медиасервиса и конфигурации. Песни ищутся и играют через YouTube. Сбой поиска показывается как ошибка, а не как пустой результат.
2. Лимит шлюза считается отдельно для каждого клиента за Caddy. Подделанный `X-Forwarded-For` его не обходит.
3. Старый образ запускается на более новой схеме. Состояние dirty по-прежнему останавливает запуск. Деплой прерывается до замены контейнеров, если дамп существующей базы не создан.
4. Все AI-маршруты ограничены: 20 запросов в минуту, перевод 60, на аккаунт или IP гостя. Гостям доступно `GUEST_AI_DAILY_LIMIT` запросов в сутки с одного IP. При недоступном Redis остаётся минутный лимит.
5. Нарезка клипов требует входа. Клипы старше суток не отдаются. Перед каждой новой нарезкой они удаляются, а кэш урезается до 1 ГиБ.
6. Вход через Google отклоняет неподтверждённый адрес.
7. Выход отзывает JWT до конца его срока, шлюз такой токен отклоняет. Ошибка сервера не мешает выйти локально.
8. Быстрый ответ планируется как Good. Easy не выводится из скорости. Уже назначенные даты карточек не меняются.

## Ограничения
- Отозвать старый ключ Spotify должен владелец: он остался в истории git.
- Откат на образ, собранный до этой правки, после новой миграции по-прежнему не запустится. Миграции должны оставаться совместимыми с предыдущей версией кода.
- Срок жизни JWT остаётся 30 дней.

## Allowed files
- `.env.example`
- `INVESTOR_PITCH_DECK.md`
- `PROJECT_OVERVIEW.md`
- `README.md`
- `context/api_specs/gateway_routes.yaml`
- `context/api_specs/iam_service.yaml`
- `context/api_specs/media_service.yaml`
- `context/progress_tracker.md`
- `context/project_overview.md`
- `deploy.sh`
- `docker-compose.yml`
- `docs/PRODUCT_ROADMAP.md`
- `substreamedu-dictionary-service-go/cmd/server/main.go`
- `substreamedu-dictionary-service-go/internal/config/config.go`
- `substreamedu-dictionary-service-go/internal/middleware/guest_quota.go`
- `substreamedu-dictionary-service-go/internal/middleware/guest_quota_test.go`
- `substreamedu-dictionary-service-go/internal/middleware/middleware.go`
- `substreamedu-dictionary-service-go/internal/repository/migrations.go`
- `substreamedu-dictionary-service-go/internal/repository/schema_ahead_test.go`
- `substreamedu-dictionary-service-go/internal/router/router.go`
- `substreamedu-dictionary-service-go/internal/router/router_test.go`
- `substreamedu-dictionary-service-go/internal/service/fsrs/engine.go`
- `substreamedu-dictionary-service-go/internal/service/fsrs/engine_advanced_test.go`
- `substreamedu-dictionary-service-go/internal/service/fsrs/engine_parameterized_test.go`
- `substreamedu-dictionary-service-go/internal/service/fsrs/engine_test.go`
- `substreamedu-frontend/public/humans.txt`
- `substreamedu-frontend/public/manifest.json`
- `substreamedu-frontend/src/components/LessonPage/TeacherWorkspace.test.tsx`
- `substreamedu-frontend/src/components/SongsPage/SongSearchPlayer.module.css`
- `substreamedu-frontend/src/components/SongsPage/SongSearchPlayer.test.tsx`
- `substreamedu-frontend/src/components/SongsPage/SongSearchPlayer.tsx`
- `substreamedu-frontend/src/components/VideoPage/components/ReelGeneratorModal.tsx`
- `substreamedu-frontend/src/components/VideoPage/hooks/useClipSource.test.ts`
- `substreamedu-frontend/src/components/VideoPage/hooks/useClipSource.ts`
- `substreamedu-frontend/src/locales/en.json`
- `substreamedu-frontend/src/services/AuthService.test.ts`
- `substreamedu-frontend/src/services/AuthService.ts`
- `substreamedu-frontend/src/services/EnhancedSongSearchService.ts`
- `substreamedu-frontend/src/services/SpotifyService.ts`
- `substreamedu-frontend/src/services/YouTubeMusicService.ts`
- `substreamedu-frontend/src/types/song.types.ts`
- `substreamedu-gateway-go/internal/middleware/ratelimit.go`
- `substreamedu-gateway-go/internal/middleware/ratelimit_test.go`
- `substreamedu-gateway-go/internal/middleware/token_revocation.go`
- `substreamedu-gateway-go/internal/middleware/token_revocation_test.go`
- `substreamedu-iam-service-go/cmd/server/main.go`
- `substreamedu-iam-service-go/internal/cache/revoked_tokens.go`
- `substreamedu-iam-service-go/internal/cache/revoked_tokens_test.go`
- `substreamedu-iam-service-go/internal/handler/auth_handler.go`
- `substreamedu-iam-service-go/internal/handler/logout_test.go`
- `substreamedu-iam-service-go/internal/middleware/middleware.go`
- `substreamedu-iam-service-go/internal/repository/migrator.go`
- `substreamedu-iam-service-go/internal/repository/schema_ahead_test.go`
- `substreamedu-iam-service-go/internal/router/router.go`
- `substreamedu-iam-service-go/internal/router/router_test.go`
- `substreamedu-iam-service-go/internal/service/google_auth_service.go`
- `substreamedu-iam-service-go/internal/service/google_auth_service_test.go`
- `substreamedu-media-service-go/cmd/server/main.go`
- `substreamedu-media-service-go/internal/client/spotify.go`
- `substreamedu-media-service-go/internal/config/config.go`
- `substreamedu-media-service-go/internal/dto/dto.go`
- `substreamedu-media-service-go/internal/handler/media_handler.go`
- `substreamedu-media-service-go/internal/repository/migrator.go`
- `substreamedu-media-service-go/internal/repository/schema_ahead_test.go`
- `substreamedu-media-service-go/internal/router/router.go`
- `substreamedu-media-service-go/internal/router/router_test.go`
- `substreamedu-media-service-go/internal/service/clip_cache.go`
- `substreamedu-media-service-go/internal/service/clip_cache_test.go`
- `substreamedu-media-service-go/internal/service/music_service.go`
- `substreamedu-media-service-go/internal/service/youtube_service.go`
- `substreamedu-notification-service-go/internal/repository/migrations.go`
- `substreamedu-notification-service-go/internal/repository/schema_ahead_test.go`

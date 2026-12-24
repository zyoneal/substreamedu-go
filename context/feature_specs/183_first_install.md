# Первый запуск на пустом сервере

## Критерии приёмки
1. Роль `substream_app` получает пароль из `POSTGRES_PASSWORD_APP`. Сервисы из `.env` по образцу работают под ней, а не под суперпользователем.
2. Словарь и Media не стартуют с `SECRET_KEY` короче 32 символов, словарь и уведомления не стартуют с таким же коротким `INTERNAL_SERVICE_KEY`. IAM уже ведёт себя так.
3. `deploy.sh` проверяет `.env` до сборки и до изменения контейнеров. Отсутствующие, короткие и опубликованные в репозитории секреты останавливают деплой. Значения в журнал не попадают.
4. Сервис словаря может писать в `shared_media` после деплоя на чистую машину.
5. Инструкция описывает путь от пустого сервера до работающего сайта, `.env.example` содержит нужные для него переменные.

## Ограничения
- На сервере с уже созданной базой старая роль в `.env` даёт предупреждение, а не остановку. Секреты проверяются всегда.
- Локальный запуск через `./local.sh` и существующие базы работают без изменения `.env`.
- Бэкапы по расписанию, восстановление и готовые образы из реестра сюда не входят.

## Allowed files
- `context/feature_specs/183_first_install.md`
- `.env.example`
- `check-env.sh`
- `deploy.sh`
- `docker-compose.yml`
- `init-db/01-init.sh`
- `docs/CD_SETUP_GUIDE.md`
- `substreamedu-dictionary-service-go/internal/repository/empty_database_test.go`
- `substreamedu-dictionary-service-go/internal/repository/check_env_test.go`
- `substreamedu-dictionary-service-go/internal/config/*.go`
- `substreamedu-dictionary-service-go/cmd/server/main.go`
- `substreamedu-media-service-go/internal/config/*.go`
- `substreamedu-media-service-go/cmd/server/main.go`
- `substreamedu-notification-service-go/internal/config/*.go`
- `substreamedu-notification-service-go/cmd/server/main.go`

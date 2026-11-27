# SubStreamEdu — Локальный запуск на Mac

Шпаргалка по локальному запуску всего стека SubStreamEdu (PostgreSQL + pgvector, Redis, Kafka/Zookeeper, 5 Go-микросервисов, React SPA и Caddy) одной командой без VPS и домена.

---

## Быстрый старт (1 команда)

```bash
./local.sh                  # поднять всё (после перезагрузки Mac — просто эта 1 команда)
```

Скрипт [local.sh](./local.sh) сам проверит Docker и автоматически запустит Colima (`4 CPU / 6 GB RAM / 40 GB disk`), поднимет контейнеры через `docker-compose.yml` + `docker-compose.local.yml` и дождётся прохождения health-чеков всех сервисов.

---

## Все команды `./local.sh`

```bash
./local.sh                  # поднять всё (после перезагрузки Mac — просто эта 1 команда)
./local.sh up --build       # пересобрать сервисы после правок в коде и поднять
./local.sh up --monitoring  # поднять также Grafana (:3001), Prometheus (:9090), Jaeger (:16686)
./local.sh down             # остановить контейнеры (данные в БД сохраняются)
./local.sh restart [svc]    # перезапустить все сервисы или один конкретный
./local.sh status           # посмотреть статус и порты контейнеров
./local.sh logs [service]   # посмотреть логи (всех или одного сервиса, например ./local.sh logs dictionary-service)
./local.sh backup           # сделать свежий локальный бэкап всех 3 БД в backups/local-<timestamp>/
./local.sh restore [dir]    # восстановить БД из backups/latest-vps-migration (или указанной папки)
```

---

## Локальные адреса и порты

| Сервис | Адрес | Примечание |
|---|---|---|
| **Приложение (основной)** | http://localhost | SPA + `/api/*` + `/auth/*` + `/videos/*` через Caddy (`Caddyfile.local`) |
| **Приложение (порт 3000)** | http://localhost:3000 | Тот же Caddy (удобно для Google OAuth origin) |
| **API Gateway health** | http://localhost:8088/gateway/actuator/health | Прямой loopback-доступ к Gateway (порт `8088`, чтобы не конфликтовать с `8080`) |
| **PostgreSQL** | `localhost:5432` | Пользователь `postgres` (пароль `postgres`) или `substream_app` (`substream_pass`); БД: `sse_iam`, `substreamedu_dictionary`, `substreamedu_media` |
| **Redis** | `localhost:6379` | Loopback |
| **Kafka** | `localhost:9094` | Loopback |
| **Grafana** *(с `--monitoring`)* | http://localhost:3001 | Порт сдвинут с `3000` на `3001`, чтобы не конфликтовать с приложением |
| **Prometheus** *(с `--monitoring`)* | http://localhost:9090 | Метрики |
| **Jaeger** *(с `--monitoring`)* | http://localhost:16686 | Трейсинг |

---

## Архитектура локальной конфигурации

Продакшн-файлы (`docker-compose.yml` и `Caddyfile`) оставлены без изменений. Локальная работа построена поверх них:

- [local.sh](./local.sh) — единый CLI-скрипт управления стеком, Colima, бэкапами и восстановлением.
- [docker-compose.local.yml](./docker-compose.local.yml) — override для `docker-compose.yml`:
  - пробрасывает Postgres (`127.0.0.1:5432`) и Gateway (`127.0.0.1:8088`);
  - монтирует `Caddyfile.local` и открывает порты `80` и `3000`;
  - убирает тяжёлый мониторинг (`prometheus`, `grafana`, `loki`, `promtail`, `jaeger`) в профиль `monitoring`.
- [Caddyfile.local](./Caddyfile.local) — локальный HTTP reverse proxy на `:80` и `:3000` без Let's Encrypt TLS и HSTS.

---

## Где хранятся данные и бэкапы (в `.gitignore`)

- **Живые БД** — в Docker volume `substreamedu-go_wordstream_pg_v3` (сохраняются между `./local.sh down` и перезагрузками Mac).
- **Снимок миграции с VPS** — `backups/latest-vps-migration/` (`sse_iam.dump`, `substreamedu_dictionary.dump`, `substreamedu_media.dump`, `globals.sql`, `manifest.txt`).
- **Исторические дампы с VPS** — `backups/vps-history/`.
- **Медиафайлы (`/videos/*`)** — `shared_media/`.
- **Секреты и ключи API** — `.env`.

> Папки `backups/`, `shared_media/`, `logs/`, файлы `*.dump` и `.env` добавлены в `.gitignore` и не попадают в git.

---

## Полезные заметки

1. **Telegram-бот (`notification-service`)**: работает по long polling, поэтому функционирует локально без домена. Если параллельно запущен второй инстанс с тем же `TELEGRAM_BOT_TOKEN` (например, на старом VPS), Telegram вернёт `409 Conflict` — достаточно остановить старый сервер.
2. **Авторизация**:
   - Вход по email (OTP-код) работает локально сразу.
   - Для Google OAuth в Google Cloud Console должны быть добавлены `http://localhost` и/или `http://localhost:3000` в *Authorized JavaScript origins*.
3. **Требования на Mac**: установленные через Homebrew `colima`, `docker`, `docker-compose`, `docker-buildx` (плагин прилинкован в `~/.docker/cli-plugins/docker-buildx`).
4. **Откат/восстановление БД**: если нужно вернуть состояние БД из последнего снимка VPS или своего локального бэкапа:
   ```bash
   ./local.sh restore                                  # из backups/latest-vps-migration
   ./local.sh restore backups/local-20261124_120000    # из конкретного локального бэкапа
   ./local.sh                                          # поднять сервисы обратно
   ```

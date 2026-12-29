# Продакшен: автодеплой, бэкапы и восстановление

Сервер сам забирает `main`. Таймер раз в две минуты проверяет, прошёл ли CI именно на последнем коммите, собирает образы, делает бэкап баз, обновляет контейнеры и проверяет страницу и API. Если новая версия не поднялась, возвращаются образы предыдущей. Ключа от сервера в GitHub нет. `deploy.sh` на этом сервере не используется.

| Что | Где на сервере |
|---|---|
| Код | `/srv/substreamedu/repo` (руками не править) |
| Настройки и секреты | `/etc/substreamedu/runtime.conf`, доступ только у root |
| Медиафайлы | `/srv/substreamedu/shared_media` |
| Текущий, предыдущий и неудачный коммит | `/var/lib/substreamedu/{current,previous,failed}` |
| Бэкапы | `/var/backups/substreamedu/{daily,release}`, по 14 последних |

Вход с Mac: `ssh substreamedu-prod`. Вход по паролю отключён. Аварийный пароль для консоли хостинга лежит в Связке ключей под именем `substreamedu-prod console`.

## Ежедневная работа

```bash
journalctl -u substreamedu-release -n 50 --no-pager   # что происходило с выкладкой
systemctl start substreamedu-release                  # проверить main сейчас
/usr/local/lib/substreamedu/release.sh retry          # повторить неудачный коммит
systemctl disable --now substreamedu-release.timer    # пауза автодеплоя, переживает перезагрузку
systemctl enable --now substreamedu-release.timer     # включить или продолжить
```

Неудачный коммит сам не повторяется: нужен `retry` или новый коммит. Миграции баз при откате не отменяются, поэтому они должны оставаться совместимыми с предыдущей версией.

Сайт в обход DNS и TLS, с Mac: `ssh -L 8088:127.0.0.1:8088 substreamedu-prod`, затем http://localhost:8088. Публичный статус: https://substreamedu.com/.well-known/release.txt.

После изменения файлов в `ops/` обновите установленные копии: `bash /srv/substreamedu/repo/ops/install.sh`. Скрипт запускает ежедневный бэкап, а автодеплой оставляет в том состоянии, в каком он был: на новом сервере его включают отдельно.

## Команды compose на сервере

```bash
cd /srv/substreamedu/repo
export COMPOSE_PROJECT_NAME=substreamedu COMPOSE_ENV_FILES=/etc/substreamedu/runtime.conf SSE_RELEASE=$(cat /var/lib/substreamedu/current)
docker compose -f docker-compose.yml -f ops/production.yml ps
```

После правки `runtime.conf` проверьте файл командой `./check-env.sh /etc/substreamedu/runtime.conf` и выполните `up -d --no-build` с теми же параметрами. Значения фронтенда попадают в него при сборке, поэтому для них нужен и `build frontend`. Пароли PostgreSQL сначала меняются в самой базе командой `\password`.

`YOUTUBE_API_KEY` нужен только медиасервису. Для выбора файлов из Google Drive заведите отдельный ключ `REACT_APP_GOOGLE_API_KEY`: он виден в браузере, ограничьте его в Google Cloud доменом сайта и Drive/Picker API.

## Восстановление данных

Автоматически данные не восстанавливаются. Сохраните текущее состояние (`/usr/local/lib/substreamedu/backup.sh manual`), проверьте копию и восстановите нужную базу:

```bash
cd /var/backups/substreamedu/daily/<дата> && sha256sum -c SHA256SUMS
docker stop iam-service dictionary-service media-service notification-service
docker exec -i substreamedu-postgres pg_restore -U postgres --clean --if-exists --single-transaction -d sse_iam < sse_iam.dump
docker start iam-service dictionary-service media-service notification-service
```

Бэкапы лежат на том же диске, что и базы. Для защиты от потери сервера копируйте `/var/backups/substreamedu` в другое место.

## DNS и GitHub

- A-записи `substreamedu.com` и `www.substreamedu.com` должны указывать на IP сервера. Caddy сам получит сертификат. Если запись сменили позже запуска, выполните `docker restart substreamedu-caddy`, чтобы не ждать следующей попытки.
- Переменная репозитория `CD_ENABLED=true` включает в GitHub Actions проверку, что сайт показывает выложенный коммит. На саму выкладку она не влияет.
- С одним `TELEGRAM_BOT_TOKEN` может работать только один бот. Не запускайте локальный `notification-service` с рабочим токеном.

# Запуск на новом сервере и автоматический деплой

После настройки каждый push в `main` проходит CI. Если он успешен, GitHub подключается к серверу по SSH и запускает `deploy.sh`. Скрипт проверяет `.env`, собирает изменённые сервисы на сервере, делает дамп баз, обновляет контейнеры и проверяет их состояние. Если проверка не прошла, он возвращает предыдущие образы. При первой установке возвращать нечего.

## 1. Подготовить сервер

Нужны Linux, Docker с плагином Compose, `git`, `curl`, `flock` (util-linux) и `fuser` (psmisc). Лимиты памяти контейнеров в сумме около 3 ГБ, сборка идёт на этом же сервере, поэтому берите не меньше 4 ГБ RAM, добавьте swap и оставьте хотя бы 20 ГБ свободного диска. С 5 ГБ сборка с нуля не прошла.

```bash
docker compose version && git --version && flock --version && fuser -V
```

- Пользователь SSH должен иметь право запускать `docker` (`root` или участник группы `docker`).
- Снаружи открыты порты 80, 443 (TCP и UDP) и порт SSH.
- A-записи `substreamedu.com` и `www.substreamedu.com` указывают на IP сервера. Сделайте это до запуска: Caddy получает сертификат при старте.

## 2. Клонировать проект и заполнить `.env`

```bash
git clone https://github.com/zyoneal/substreamedu-go.git ~/substreamedu-go
```

```bash
cd ~/substreamedu-go && cp .env.example .env && chmod 600 .env
```

Обязательные переменные. Для каждой свой секрет, `openssl rand -hex 32` создаёт подходящий.

| Переменная | Для чего |
|---|---|
| `SECRET_KEY` | Подпись токенов входа. После замены всем нужно войти заново |
| `INTERNAL_SERVICE_KEY` | Запросы между сервисами |
| `REDIS_PASSWORD` | Redis |
| `POSTGRES_PASSWORD` | Суперпользователь PostgreSQL |
| `POSTGRES_PASSWORD_APP` | Роль `substream_app`, под которой работают сервисы |

`POSTGRES_USER_APP=substream_app` оставьте как есть. В `ALLOWED_ORIGINS` укажите `https://substreamedu.com,https://www.substreamedu.com`.

Ключи провайдеров:

- **Вход:** `GOOGLE_OAUTH_CLIENT_ID` и `GOOGLE_OAUTH_CLIENT_SECRET` для Google, `SPRING_MAIL_USERNAME` и `SPRING_MAIL_PASSWORD` для кода по почте. Нужен хотя бы один способ.
- **AI:** `DEEPSEEK_API_KEY`, `GROQ_API_KEY`, `GEMINI_API_KEY`.
- **Медиа:** `YOUTUBE_API_KEY`, `SUBDL_API_KEY`, `PIXABAY_API_KEY`.
- **Бот:** `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME`. С одним токеном может работать только один сервер.

Для копий баз вне сервера задайте `BACKUP_S3_URI` или `BACKUP_RCLONE_REMOTE`. Без них дампы лежат на том же диске.

```bash
./check-env.sh
```

Скрипт показывает имена переменных с ошибками и не печатает значения. `deploy.sh` запускает его сам и без обязательных настроек не продолжает.

## 3. Первый запуск

```bash
PROJECT_DIR="$HOME/substreamedu-go" ./deploy.sh
```

Базы, роль и таблицы создаются сами. В конце должно быть `Enterprise Deployment Rollout Successful!`. Затем проверьте сайт снаружи: недоступность домена `deploy.sh` отмечает только предупреждением.

```bash
curl -fsS https://substreamedu.com/api/health
```

## 4. Включить автоматический деплой

GitHub → Settings → Secrets and variables → Actions:

| Секрет | Значение |
|---|---|
| `SSH_HOST` | IP сервера |
| `SSH_USER` | Пользователь SSH |
| `SSH_PRIVATE_KEY` | Закрытый ключ, созданный для деплоя. Открытый добавьте в `~/.ssh/authorized_keys` на сервере |
| `SSH_PORT` | Если порт не 22 |
| `PROJECT_DIR` | Не нужен, если проект лежит в `~/substreamedu-go` |

Затем на вкладке Variables создайте переменную репозитория `CD_ENABLED` со значением `true`. Без неё CD пропускает деплой. Чтобы приостановить деплой, например пока сервера нет, удалите переменную.

После следующего слияния в `main` результат виден в Actions → Continuous Delivery (CD).

## Если нужно изменить настройки

- Изменили `.env`: снова запустите `deploy.sh`, как в шаге 3. Без новых коммитов он пересобирает все сервисы, в том числе фронтенд, куда ключи Google попадают при сборке.
- `POSTGRES_PASSWORD_APP` и `POSTGRES_PASSWORD` применяются при создании пустой базы. Позже сначала смените пароль командой `\password substream_app` или `\password postgres` в `docker compose exec postgres psql -U postgres`, затем значение в `.env` и запустите `deploy.sh`. Пока он не закончит, новые подключения к базе не работают.
- Если база создана раньше и сервисы работают под `postgres`, не меняйте `POSTGRES_USER_APP`: таблицы принадлежат старой роли. `deploy.sh` в этом случае только предупреждает.
- Состояние и журналы: `docker compose ps`, `docker compose logs --tail=100 <сервис>`.

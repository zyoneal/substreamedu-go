# AGENTS.md: SubStreamEdu Agent Operating System

AI-платформа изучения языков по стриминговому медиа (YouTube, фильмы, субтитры SRT/VTT, книги EPUB/TXT) с интервальным повторением FSRS и Telegram-ботом. Репозиторий управляется по **Senior Engineer Spec-Driven Development (SDD)** с машинно-проверяемыми гардами.

> [!IMPORTANT]
> Этот файл — **карта и оглавление** (<= 12 KiB), а не энциклопедия. Подгружайте детальные документы строго под домен задачи.

---

## 1. Pre-Flight Context Map (Progressive Disclosure)

### Всегда (любая задача):
1. [`context/project_overview.md`](file:///Users/test/Desktop/substreamedu-go/context/project_overview.md) — продуктовые границы и user flows.
2. [`context/architecture.md`](file:///Users/test/Desktop/substreamedu-go/context/architecture.md) — слои, сервисы, хранилища, системные инварианты.
3. [`context/progress_tracker.md`](file:///Users/test/Desktop/substreamedu-go/context/progress_tracker.md) — единый трекер активной работы и последних ADR (<= 180 строк).
4. Активная спека в [`context/feature_specs/`](file:///Users/test/Desktop/substreamedu-go/context/feature_specs/) (для Ship-задач > 100 LOC).

### По домену задачи:
- **Go-микросервисы** (`substreamedu-*-go/`): [`context/code_standards.md`](file:///Users/test/Desktop/substreamedu-go/context/code_standards.md) (§1, §3), [`context/api_specs/`](file:///Users/test/Desktop/substreamedu-go/context/api_specs/), [`context/expected_load.md`](file:///Users/test/Desktop/substreamedu-go/context/expected_load.md).
- **Frontend SPA** (`substreamedu-frontend/`): [`context/code_standards.md`](file:///Users/test/Desktop/substreamedu-go/context/code_standards.md) (§2), [`context/ui_context.md`](file:///Users/test/Desktop/substreamedu-go/context/ui_context.md).
- **Стандарты инженерии / рефакторинга / аудита**: [`context/ai_workflow_rules.md`](file:///Users/test/Desktop/substreamedu-go/context/ai_workflow_rules.md), глоссарий [`CONTEXT.md`](file:///Users/test/Desktop/substreamedu-go/CONTEXT.md).

---

## 2. Карта репозитория и команды

| Компонент | Назначение |
|---|---|
| `substreamedu-gateway-go/` | Единая точка входа (`:8080`), маршрутизация, rate-limit, ревокация JWT в Redis |
| `substreamedu-iam-service-go/` | Пользователи, Google OAuth2, JWT, квоты, промокоды (`:3002`, БД `sse_iam`) |
| `substreamedu-dictionary-service-go/` | Словарь, FSRS (Recognition/Production), экспорт Anki/CSV, AI-перевод/уроки (`:3003`, БД `substreamedu_dictionary`) |
| `substreamedu-media-service-go/` | Парсинг SRT/VTT, метаданные YouTube, поиск SubDL (`:3004`, БД `substreamedu_media`) |
| `substreamedu-notification-service-go/` | Telegram-бот, ежедневные карточки, Kafka-консьюмер (`:3005`) |
| `substreamedu-frontend/src/` | React 18 + TypeScript SPA (Cinematic Espresso / Pixzen Editorial, плеер, `/learning`, `/books`) |
| `.harness/` & `verify.sh` | Машинные гарды, анти-тамперинг, проверка гигиены и E2E smoke-инварианты |

| Команда | Что делает |
|---|---|
| `./verify.sh` (или `make verify`) | **Единый Definition of Done**: hygiene + anti-tamper + spec-scope + Go lint/tests + Frontend tsc/lint/tests + `Verified HEAD SHA` |
| `E2E=true E2E_BROWSER=true ./verify.sh` | DoD + full-stack HTTP & headless Chromium browser E2E smoke против локального стека |
| `./local.sh` / `diag` / `smoke` / `e2e` | Запуск стека (`:80`, `:3000`), runtime-диагностика, HTTP E2E smoke, headless browser E2E |
| `make harness-test` / `make install-hooks` | Самотестирование харнеса (с mutation checks) / установка локального git `pre-commit` хука |

---

## 3. Core Execution Rules (Non-Negotiable)

1. **One Task / Spec at a Time (`WIP = 1`)**: Не смешивайте несвязанные фичи и рефакторинги в одной сессии.
2. **Machine-Enforced Scope Boundary**: Редактируйте только файлы из `## Allowed files` активной спеки (проверяется [`.harness/scripts/check-spec-scope.sh`](file:///Users/test/Desktop/substreamedu-go/.harness/scripts/check-spec-scope.sh)).
3. **Fast-Path (<= 100 LOC)**: Для точечных фиксов <= 100 строк без смены контрактов/схем/конфигов спека не нужна: RED-тест -> минимальный фикс -> `./verify.sh`.
4. **Anti-Tamper Guard**: Запрещено менять конфиги компиляторов, линтеров, CI и `.harness/*` ради прохождения проверок ([`.harness/scripts/check-protected-files.sh`](file:///Users/test/Desktop/substreamedu-go/.harness/scripts/check-protected-files.sh), кроме явной human chore задачи с `ALLOW_PROTECTED_CHANGES=true`).
5. **Ship vs Scout**: Ship-задачи меняют код через спеку и `./verify.sh`; Scout-задачи (исследование, аудит) строго read-only.
6. **Feedback Loop & Runtime Observability First**: При любом баге сначала сделайте 1-командное воспроизведение (RED-тест) и при необходимости снимите runtime-срез через `./local.sh diag` перед правкой кода.
7. **Deep Modules & Design It Twice**: Прячьте сложность за чистыми швами; для нетривиальной архитектуры фиксируйте 2–3 альтернативы в спеке.
8. **Never Tear Down Unlanded Work**: Запрещены `git reset --hard`, `git checkout -- .`, `git clean -f`, `git push --force`, `--no-verify`, `pkill`, `killall` (перехватывается [`.harness/scripts/devin-pre-exec.sh`](file:///Users/test/Desktop/substreamedu-go/.harness/scripts/devin-pre-exec.sh) в Devin и `.claude/settings.json`).
9. **Single DoD & Commit-SHA Verification**: Задача завершена только после зелёного `./verify.sh` на **текущем** `git rev-parse HEAD` после финальной правки.
10. **Mutation Check**: Для нового/изменённого теста временно сломайте целевое поведение, убедитесь в RED, верните фикс и подтвердите GREEN.
11. **E2E & Browser Validation**: Unit-тесты не доказывают работоспособность UI/интеграции. Для изменений пользовательских потоков прогоняйте `./local.sh smoke` и/или [`.agents/workflows/e2e-validate.md`](file:///Users/test/Desktop/substreamedu-go/.agents/workflows/e2e-validate.md).
12. **Fresh-Session Review Loop (`/review-loop`)**: Нетривиальные Ship-задачи ревьюятся отдельным субагентом в чистом контексте ([`.agents/workflows/review-loop.md`](file:///Users/test/Desktop/substreamedu-go/.agents/workflows/review-loop.md): один ревьюер на задачу, `blocker`/`must-fix`/`minor`, evidence-based rebuttal, cap 5 раундов).
13. **Single Progress Tracker + Anti-Entropy**: Обновляйте [`context/progress_tracker.md`](file:///Users/test/Desktop/substreamedu-go/context/progress_tracker.md) на старте и финише; при приближении к 180 строкам архивируйте старые ADR в [`context/archive/progress_tracker_history.md`](file:///Users/test/Desktop/substreamedu-go/context/archive/progress_tracker_history.md) (проверяется [`.harness/scripts/check-harness-hygiene.sh`](file:///Users/test/Desktop/substreamedu-go/.harness/scripts/check-harness-hygiene.sh)).
14. **Pilot-First Localization & Value-Unit Reporting**: Многоязычный copy тестируйте на 1 пилотном языке; отчёты формулируйте в проверенных единицах ценности (positive + negative checks), а не в LOC.

---

## 4. Инварианты и окружение

- **Auth**: Во всех мутирующих маршрутах (`POST`, `PUT`, `PATCH`, `DELETE`) `userId` берётся строго из проверенного JWT-контекста (`c.Get("userId")`), никогда из query/headers.
- **UI**: Строго токены Cinematic Espresso (`#0d0c0b`) / Pixzen Editorial (`e-Ukraine`, `JetBrains Mono`), без сырых hex-цветов вне токенов и без UI-эмодзи.
- **Env vars**: `JWT_SECRET`, `INTERNAL_SERVICE_KEY`, `DEEPSEEK_API_KEY`, `GROQ_API_KEY`, `GEMINI_API_KEY`, `SUBDL_API_KEY`, `YOUTUBE_API_KEY`, `TELEGRAM_BOT_TOKEN`, `SRS_GATE_PRODUCTION_CARDS`.

---

<!-- autopilot:start -->
## 5. Autopilot Integration

Для полных сборок из брифа используется навык `/autopilot` ([`.agents/skills/autopilot/SKILL.md`](file:///Users/test/Desktop/substreamedu-go/.agents/skills/autopilot/SKILL.md)); артефакты сборок и дашборд лежат в `.autopilot/`.
- **Единое разделение памяти**: текущие задачи и ADR ведутся в [`context/progress_tracker.md`](file:///Users/test/Desktop/substreamedu-go/context/progress_tracker.md); в [`.autopilot/PROGRESS.md`](file:///Users/test/Desktop/substreamedu-go/.autopilot/PROGRESS.md) хранятся только стоящие договорённости (`Договорились`) и открытые хвосты между прогонами Autopilot (без дублирования каждой спеки).
- **Срез git-истории** (не читайте весь лог):
  - Изменения после последней сборки Autopilot: `git log --oneline "$(git log -1 --format=%h --grep='^Autopilot: сборка сдана')"..HEAD -- . ':(exclude).autopilot'`
  - История файла / поиск символа: `git log --oneline -10 -- <file>` / `git log --oneline -S "<fragment>"`
- Заголовок `Autopilot: сборка сдана` резервируется исключительно за `/autopilot`.
<!-- autopilot:end -->

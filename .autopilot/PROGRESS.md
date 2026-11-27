<!-- autopilot:progress -->
# SubStreamEdu — Standing Agreements & Autopilot Handoff

Последняя сборка Autopilot: `.autopilot/2026-11-02-substreamedu-autopilot-integration/` — Установлен навык Autopilot v2.2.1 и настроен контур памяти, глоссария и дашборда для SubStreamEdu.

> [!NOTE]
> Единый журнал текущих задач, спеков и ADR ведётся в [`context/progress_tracker.md`](file:///Users/test/Desktop/substreamedu-go/context/progress_tracker.md) (история: [`context/archive/progress_tracker_history.md`](file:///Users/test/Desktop/substreamedu-go/context/archive/progress_tracker_history.md)). Этот файл хранит только стоящие договорённости (`Договорились`) и открытые хвосты между прогонами `/autopilot`.

## Договорились — не пересматривать

- Все изменения свыше 100 строк обязаны сопровождаться спецификацией в `context/feature_specs/` со списком `## Allowed files` (`.harness/scripts/check-spec-scope.sh`).
- Конфигурационные файлы из `.harness/protected-files` (`.golangci.yml`, `go.work`, `go.mod`, `package.json`, `tsconfig.json`, `verify.sh`, `.harness/`, `.claude/settings.json`, `.github/workflows/ci.yml`) неприкосновенны для агентов без явной human chore задачи (`ALLOW_PROTECTED_CHANGES=true`).
- Визуальная система фронтенда — строго Warm Cinematic Espresso (`#0d0c0b`) / Pixzen Editorial (`#f5f3ef`, шрифты `e-Ukraine` и `JetBrains Mono`, без UI-эмодзи и сырых hex-цветов вне токенов).
- Все мутирующие маршруты микросервисов извлекают `userId` строго из проверенного JWT-контекста.
- Память репозитория защищена от энтропии через `.harness/scripts/check-harness-hygiene.sh` (`AGENTS.md` <= 12 KiB, `context/progress_tracker.md` <= 180 строк).

## Не доделано

—

## Известные баги

—

# Воспроизводимый выбор проверок по изменениям Git

Проверять обе стороны переноса и объединять изменения ветки, индекса, рабочего дерева и новые файлы.
При недоступной базе сравнения или экранированном пути запускать полный набор проверок.
Для локальной ветки без remote можно явно задать BASE_REF=HEAD, если нужны только незакоммиченные изменения.

План без запуска сборки показывает `VERIFY_DRY_RUN=true ./verify.sh`.
Матрица входит в `make harness-test` и CI. Отдельный сценарий запускается без сети и сервисов
командой `python3 .harness/scripts/test_verify_scope.py Scope.test_staged_move`.
Каждый тест создаёт временный Git-репозиторий и сравнивает точный список сервисов и флаг фронтенда.

## Allowed files

- `context/feature_specs/137_verify_scope.md`
- `verify.sh`
- `.harness/scripts/test-harness.sh`
- `.harness/scripts/test_verify_scope.py`

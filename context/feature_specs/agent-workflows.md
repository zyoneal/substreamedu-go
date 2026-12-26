# Покрытие изменений и передача работы

По итогам сравнения с [Everything Claude Code](https://github.com/worldflowai/everything-claude-code/tree/432485ba6b92c14fb357276a98957f348bcff9ee/commands)
адаптируем test-coverage, checkpoint и learn. В verify.sh уже есть проверки Go и
React, в .agents есть TDD, диагностика, review и E2E. Сохраняем один источник
инструкций для обоих клиентов. Глобальные плагины, MCP и запись истории сеансов
для этих задач не нужны.

- Сравнить рабочие файлы с общей базой веток, включить новые файлы.
- Сопоставить изменения с блоками Go и строками Jest. Показать пропуски,
  отличить отсутствие данных от полного покрытия. Ошибка тестов прерывает отчёт.
- Передавать состояние задачи без stash, коммитов и фоновых хуков.
- Проверить на временном Git-репозитории, реальном профиле и через ./verify.sh.

## Allowed files
- `context/feature_specs/agent-workflows.md`
- `AGENTS.md`
- `.agents/skills/sse-coverage/SKILL.md`
- `.agents/skills/sse-coverage/scripts/coverage_diff.py`
- `.agents/skills/sse-coverage/scripts/test_coverage_diff.py`
- `.agents/skills/sse-checkpoint/SKILL.md`
- `.claude/skills/sse-coverage/SKILL.md`
- `.claude/skills/sse-checkpoint/SKILL.md`
- `.claude/skills/sse-build-fix/SKILL.md`
- `.claude/skills/sse-review-diff/SKILL.md`

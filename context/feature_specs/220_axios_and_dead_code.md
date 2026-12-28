# Обновление axios и удаление неиспользуемого кода

Пункты 6 и 8 аудита от 28.12.2026. Поведение приложения не меняется.

## Изменения
1. `axios` 1.8.2 → 1.23.0: уходят все 34 предупреждения `npm audit` для этого пакета.
2. Удалён `gsap`: его никто не импортирует.
3. Удалены `DynamicText`, `StepProgress`, `PaginationDots` со стилями и тестами: их использовали только собственные тесты.
4. Удалены `AIService.GenerateLeechAid` и `AIService.GenerateEmbedding`: их никто не вызывает.

## Не входит
- Переход на react-router 7.
- `rs256_service.go`.

## Allowed files
- `context/feature_specs/220_axios_and_dead_code.md`
- `context/ui_context.md`
- `context/progress_tracker.md`
- `PROJECT_OVERVIEW.md`
- `.agents/skills/substreamedu-design-scaling/SKILL.md`
- `substreamedu-dictionary-service-go/internal/service/ai_service.go`
- `substreamedu-frontend/package.json`
- `substreamedu-frontend/package-lock.json`
- `substreamedu-frontend/src/components/ui/**`
- `substreamedu-frontend/src/services/AxiosService.test.ts`

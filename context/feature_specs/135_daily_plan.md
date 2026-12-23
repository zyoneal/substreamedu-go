# P1-03. Персональный план на сегодня

На дашборде показать доступную очередь, продолжение видео с позиции или книги с прогрессом и упражнение на одну фразу без оценки FSRS. Для пустого словаря дать пример без запроса слов. Для нулевой очереди не предлагать обязательное повторение. При недоступной статистике не показывать нули, онбординг и ложный успех. Показать ближайший срок задания и просрочку отдельно, не считать выполненные работы. Сохранить маршруты, статистику и доступ к остальным материалам. Проверить мобильную вёрстку, ошибки и повторные нажатия.

## Allowed files

- `context/feature_specs/135_daily_plan.md`
- `docs/PRODUCT_ROADMAP.md`
- `substreamedu-frontend/src/components/DashboardPage/DashboardPage.tsx`
- `substreamedu-frontend/src/components/DashboardPage/DashboardPage.test.tsx`
- `substreamedu-frontend/src/components/DashboardPage/dashboardUtils.ts`
- `substreamedu-frontend/src/components/DashboardPage/useDashboardData.ts`
- `substreamedu-frontend/src/components/DashboardPage/components/DailyPlan.tsx`
- `substreamedu-frontend/src/components/DashboardPage/components/QuickRecall.tsx`
- `substreamedu-frontend/src/components/DashboardPage/css/DashboardPage.module.css`
- `substreamedu-frontend/src/locales/homeTranslations.ts`
- `substreamedu-frontend/src/services/DictionaryService.ts`
- `substreamedu-frontend/src/services/DictionaryService.test.ts`
- `substreamedu-frontend/src/hooks/useRecentVideos.ts`
- `substreamedu-frontend/src/components/VideoPage/hooks/useVideoPlayer.ts`
- `substreamedu-frontend/src/components/VideoPage/hooks/useVideoPlayer.test.ts`
- `substreamedu-dictionary-service-go/internal/repository/assignment_repository.go`

## Проверка выборки

При более чем 20 просроченных заданиях результат ограничен 20 строками, содержит ближайшее предстоящее задание и последнюю просрочку. Задания без срока идут после датированных. Проверить фактический запрос в PostgreSQL на синтетической выборке.

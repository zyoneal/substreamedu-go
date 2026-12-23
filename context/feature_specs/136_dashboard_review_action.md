# Одна точка входа в повторение на дашборде

Внутри дашборда оставить одну ссылку на очередь в плане, убрать повторные счётчики и второе действие из статистики. При пустой очереди оставить одно состояние. Показать отдельно реальный прогноз при наличии будущих повторений, прогресс словаря и серию. Локализовать подписи статистики. Проверить украинский сценарий с 50 карточками, смешанную очередь и нулевую очередь.

## Allowed files

- `context/feature_specs/136_dashboard_review_action.md`
- `substreamedu-frontend/src/components/DashboardPage/components/DashboardTelemetryCards.tsx`
- `substreamedu-frontend/src/components/DashboardPage/DashboardPage.test.tsx`
- `substreamedu-frontend/src/components/DashboardPage/dashboardUtils.ts`
- `substreamedu-frontend/src/components/DashboardPage/css/DashboardPage.module.css`
- `substreamedu-frontend/src/components/ui/DueForecastChart.tsx`
- `substreamedu-frontend/src/locales/homeTranslations.ts`
- `substreamedu-frontend/src/services/DictionaryService.ts`
- `substreamedu-frontend/src/services/DictionaryService.test.ts`

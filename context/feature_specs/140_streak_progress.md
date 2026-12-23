# Прогресс без активной серии

Когда серия равна нулю, на главной странице показываем приглашение начать серию и сохраняем календарь недели. При наличии слов доступна отдельная кнопка экспорта прогресса. В пустом словаре без серии экспорт скрыт.

Превью, PNG и текст для отправки используют размер словаря без упоминания нулевой серии. Дополнительные показатели без данных и пустую неделю в экспорте пропускаем. Если серия активна, она остаётся главным показателем. Проверить пустой словарь, словарь без серии и активную серию, включая украинские формы числительных.

## Allowed files

- `context/feature_specs/140_streak_progress.md`
- `substreamedu-frontend/src/components/DashboardPage/DashboardPage.test.tsx`
- `substreamedu-frontend/src/components/DashboardPage/components/DashboardTelemetryCards.tsx`
- `substreamedu-frontend/src/components/DashboardPage/components/StreakShareModal.tsx`
- `substreamedu-frontend/src/components/DashboardPage/components/StreakShareModal.test.tsx`
- `substreamedu-frontend/src/components/DashboardPage/components/StreakShareModal.module.css`
- `substreamedu-frontend/src/components/DashboardPage/css/DashboardPage.module.css`
- `substreamedu-frontend/src/locales/en.json`
- `substreamedu-frontend/src/locales/homeTranslations.ts`

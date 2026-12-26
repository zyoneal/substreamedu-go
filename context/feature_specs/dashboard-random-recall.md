# Непрерывная разминка на /dashboard

Обновляет ограничение из спецификации 197. Выбирать случайный порядок
внутри страницы словаря, подгружать следующие страницы по курсору.
Пропускать дубликаты и неподходящие пары. После полного прохода перемешивать
все подходящие карточки, исключая немедленный повтор при наличии выбора.
Скрывать ответ при каждом переходе. Сохранить ограниченное число текстур,
локализованные примеры для пустого словаря и независимость от FSRS.

Проверки — переход через пятую карточку, курсор, повторное перемешивание,
скрытие ответа, отказ сети, verify.sh, smoke и e2e.

## Allowed files
- `context/feature_specs/dashboard-random-recall.md`
- `substreamedu-frontend/src/components/DashboardPage/components/TodayScene.tsx`
- `substreamedu-frontend/src/components/DashboardPage/useRecall.ts`
- `substreamedu-frontend/src/components/DashboardPage/recall.logic.ts`
- `substreamedu-frontend/src/components/DashboardPage/dashboardScene.test.ts`
- `substreamedu-frontend/src/components/DashboardPage/DashboardPage.test.tsx`
- `substreamedu-frontend/src/services/DictionaryService.ts`
- `substreamedu-frontend/src/services/DictionaryService.test.ts`
- `substreamedu-frontend/src/components/PhraseStage/stage.ts`
- `substreamedu-frontend/src/components/PhraseStage/usePhraseStage.ts`

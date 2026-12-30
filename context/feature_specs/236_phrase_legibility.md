# 236 · Читаемые слова на объёмных карточках

В практике слово «финансирование» при повороте к читателю вытянуто по
вертикали. Боковые грани перекрывают интервалы и просветы внутри букв.

## Решение

Учитывать длину обеих надписей при выборе высоты. Сохранить слова целиком,
дать буквам больше места и ограничить глубину в положении для чтения.
При повороте сохранить объём и переход от слова к переводу. Применить
одинаковые правила к практике и разминке на дашборде. Сохранить поведение
главной, входа и режима без движения. В текстовой версии без WebGL
учитывать ширину длинных слов, чтобы последняя буква не оставалась одна.

## Allowed files

- `context/feature_specs/236_phrase_legibility.md`
- `substreamedu-frontend/src/components/PhraseStage/compose.ts`
- `substreamedu-frontend/src/components/PhraseStage/compose.test.ts`
- `substreamedu-frontend/src/components/PhraseStage/stage.ts`
- `substreamedu-frontend/src/components/PhraseStage/stage.test.ts`
- `substreamedu-frontend/src/components/DashboardPage/recall.logic.ts`
- `substreamedu-frontend/src/components/DashboardPage/dashboardScene.test.ts`
- `substreamedu-frontend/src/components/DashboardPage/components/TodayScene.tsx`
- `substreamedu-frontend/src/components/LearningPage/room/room.logic.ts`
- `substreamedu-frontend/src/components/LearningPage/room/room.logic.test.ts`
- `substreamedu-frontend/src/components/HomePage/scene/sdf.ts`
- `substreamedu-frontend/src/components/HomePage/scene/renderer.ts`
- `substreamedu-frontend/src/components/HomePage/scene/shader.ts`

## Проверка

Проверить в Chrome пару funding → финансирование, короткие слова, фразы
в две строки, поворот и положение покоя на компьютере и телефоне.
Запустить тесты, verify.sh и локальные smoke и e2e.

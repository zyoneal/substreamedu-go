# Dashboard: «Твої фрази»

Владелец попросил сделать `/dashboard` в стиле новой главной (Spec 195) и входа (Spec 196) (25.12.2026).

## Поведение
1. После входа открывается та же золотая комната, в которую ведут «двери»: без белой вспышки, шапка стоит на фоне комнаты.
2. Слева один следующий шаг: повторить карточки, продолжить видео или выбрать первое. Ниже задания, видео и серия.
3. Справа 3D-скульптура из сохранённых фраз ученика (до 5 случайных из 24 последних). Она один раз собирается из осколков.
   «Показать значение» поворачивает её к переводу, «Следующая фраза» меняет фразу. Перевод не виден до нажатия.
   Это разминка: на расписание FSRS она не влияет.
4. Слишком длинные фразы не вырезаются. Если подходящих нет или словарь пуст, стоит пример с подписью «Пример».
5. Материалы: шесть комнат в цветах главной.
6. Словарь: город из реальных чисел. Башни это изученные слова, низкие дома это слова в изучении, пустые участки это новые.
   Если слов больше 150, подпись говорит, сколько слов в одном доме. Рядом прогноз повторений на 7 дней.
7. Ничего не повторяется по кругу. `prefers-reduced-motion`: без движения. Без WebGL 2: тот же текст.
8. Тексты страницы есть на всех 8 языках интерфейса.

## Устройство
- `PhraseStage/compose.ts` раскладывает любую пару «фраза и перевод» в одну или две строки; `usePhraseStage` принимает несколько пар.
- Изменение размера холста больше не оставляет чёрный кадр (общая правка для `/`, `/login` и `/dashboard`).
- Бэкенд, контракты и `package.json` не меняются. `items/light` запрашивается один раз при открытии (`limit=24`).

## Allowed files
- `context/feature_specs/197_dashboard_scene.md`
- `context/progress_tracker.md`
- `DESIGN.md`
- `substreamedu-frontend/src/components/DashboardPage/**`
- `substreamedu-frontend/src/components/PhraseStage/**`
- `substreamedu-frontend/src/components/LoginPage/LoginPage.tsx`
- `substreamedu-frontend/src/components/HomePage/scene/**`
- `substreamedu-frontend/src/components/Header.module.css`
- `substreamedu-frontend/src/services/DictionaryService.ts`
- `substreamedu-frontend/src/services/DictionaryService.test.ts`
- `substreamedu-frontend/src/locales/**`
- `substreamedu-frontend/src/styles/tokens.css`
- `substreamedu-frontend/src/styles/homeScene.css`

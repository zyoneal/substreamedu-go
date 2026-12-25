# Вход: «Сезаме, відчинися»

Владелец попросил сделать остальные страницы в стиле новой главной (Spec 195) и начать со входа (25.12.2026).

## Поведение
1. Слева форма, справа 3D-фраза OPEN SESAME. При открытии она один раз поворачивается с языка посетителя на английский. На телефоне фраза стоит над формой.
2. Каждая цифра кода поворачивает фразу на 1/6 к языку посетителя, субтитр выделяется вместе с ней. После шестой цифры код проверяется сам, один раз.
3. Неверный код: фраза рассыпается и собирается, поле очищается, причина видна текстом.
4. Успешный вход (код или Google): комната становится золотой, строки раздвигаются, как двери, затем открывается приложение (1,15 с; без 3D 0,4 с).
5. Фразу можно повернуть кнопкой в субтитре или рукой. Ничего не повторяется по кругу.
6. `prefers-reduced-motion`: без движения. Без WebGL 2: тот же текст.
7. Адрес проверяется после ввода, а не с первой буквы. При возврате к почте адрес сохраняется.
8. Тексты страницы есть на всех 8 языках интерфейса.

## Устройство
- `PhraseStage/` это общая часть для следующих страниц: `usePhraseStage(look, turn)` и команды `nudge`, `crumble`, `open`. Рендер и цвета общие с главной.
- Бэкенд, контракты и `package.json` не меняются.

## Allowed files
- `context/feature_specs/196_login_open_sesame.md`
- `context/progress_tracker.md`
- `DESIGN.md`
- `substreamedu-frontend/src/components/LoginPage/**`
- `substreamedu-frontend/src/components/PhraseStage/**`
- `substreamedu-frontend/src/components/HomePage/scene/engine.ts`
- `substreamedu-frontend/src/components/HomePage/scene/timeline.logic.ts`
- `substreamedu-frontend/src/locales/**`
- `substreamedu-frontend/src/styles/tokens.css`
- `substreamedu-frontend/src/styles/homeScene.css`

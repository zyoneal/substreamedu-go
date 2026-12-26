# Аккаунт, Telegram-бот и служебные экраны

Владелец попросил перевести на новый дизайн все страницы, которые ещё остались в старом (26.12.2026). Это первая часть:
`/profile`, `/telegramBot`, 404, экран загрузки и `/tt`.

## Поведение
1. `/profile`: посетитель стоит жёлтой фигурой на скамье со своим именем (без имени там почта). Рядом сохранённые слова и переводы:
   чем больше число, тем выше брусок. Слова ведут в словарь. При включённых лимитах на бруске видно, сколько использовано.
2. Имя и фото меняются на странице, без окна: имя сразу пишется на скамье, фото становится лицом фигуры. Escape отменяет.
   Нажатие на фигуру тоже открывает правку.
3. Ниже классы и код учителя, язык перевода, бот, поддержка, промокод. Возможности и тексты те же, что были.
4. `/telegramBot`: время напоминания стоит на объёмных часах, цифра перекатывается при изменении, под ней тема. Команда копируется, как раньше.
   Если аккаунт не загрузился, есть «Попробовать ещё раз» (раньше не было).
5. 404: фраза WRONG TURN сама поворачивается к значению на языке посетителя.
6. Экран загрузки сразу в цвете будущей страницы, через 0,3 с появляется катящийся куб.
7. `/tt`: объёмные три точки в том углу, где их надо нажать.
8. В цветных комнатах текущий раздел в шапке подчёркнут, белой плашки нет.
9. Объём есть с первого кадра (`solids.test.ts`). `prefers-reduced-motion`: без движения. Тексты есть на всех 8 языках.
10. Проверяются 1920×1080, 1440×744, 1024×768, 768×806, 500×707, 390×844, 360×640.

## Устройство
- Комната, скамья, фигура, поля и кнопки общие с `/groups`; часы это `shared/TurningSolid`; 404 это `SayingRoom` из практики.
- `routes/pageRooms.ts`: цвет страницы до загрузки её кода. Страница, которую переводят в новый дизайн, добавляет туда строку.
- Бэкенд, контракты и `package.json` не меняются.

## Allowed files
- `context/feature_specs/208_account_and_service_pages.md`
- `context/progress_tracker.md`
- `context/archive/progress_tracker_history.md`
- `DESIGN.md`
- `PROJECT_OVERVIEW.md`
- `substreamedu-frontend/src/components/ProfilePage/**`
- `substreamedu-frontend/src/components/TelegramBotPage/**`
- `substreamedu-frontend/src/components/NotFoundPage/**`
- `substreamedu-frontend/src/components/LoadingPage/**`
- `substreamedu-frontend/src/components/TiktokPage/**`
- `substreamedu-frontend/src/components/LearningPage/room/**`
- `substreamedu-frontend/src/components/Header.module.css`
- `substreamedu-frontend/src/components/shared/TurningSolid.module.css`
- `substreamedu-frontend/src/components/VideoPage/hall/solids.test.ts`
- `substreamedu-frontend/src/routes/**`
- `substreamedu-frontend/src/locales/**`
- `substreamedu-frontend/src/styles/tokens.css`

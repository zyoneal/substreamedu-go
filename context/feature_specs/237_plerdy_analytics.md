# 237 · Plerdy на всех страницах

Владелец подключает Plerdy (тепловые карты, записи сессий) к substreamedu.com.

## Решение

Код владельца стоит один раз в `<head>` файла `public/index.html`, переходы SPA
скрипт отслеживает сам. В `script-src` боевого CSP добавлен только
`https://a.plerdy.com`: `connect-src` и `img-src` уже разрешают `https:`.
Plerdy маскирует поля ввода, но записывает текст страницы. Имена, почта и коды
приглашения помечены `data-private`, такие элементы скрипт не записывает.
Новое место с именем или почтой пользователя получает ту же пометку.

Адреса страниц уходят в Plerdy целиком, включая `/lesson/:shareToken`.

## Allowed files

- `Caddyfile`
- `context/feature_specs/237_plerdy_analytics.md`
- `substreamedu-frontend/public/index.html`
- `substreamedu-frontend/src/components/AdminDashboard/UserList.tsx`
- `substreamedu-frontend/src/components/AdminDashboard/UserRow.tsx`
- `substreamedu-frontend/src/components/GroupsPage/GroupDetailPage.tsx`
- `substreamedu-frontend/src/components/GroupsPage/classroom/ClassScene.tsx`
- `substreamedu-frontend/src/components/GroupsPage/classroom/Homework.tsx`
- `substreamedu-frontend/src/components/GroupsPage/classroom/MemberTable.tsx`
- `substreamedu-frontend/src/components/LessonPage/SubmissionReview.tsx`
- `substreamedu-frontend/src/components/ProfilePage/AccountScene.tsx`
- `substreamedu-frontend/src/components/ProfilePage/EditProfile.tsx`
- `substreamedu-frontend/src/components/ProfilePage/ProfilePage.tsx`
- `substreamedu-frontend/src/plerdy.test.ts`

## Проверка

Сборка с боевым CSP в Chromium: скрипт загружается один раз, запросы уходят,
нарушений CSP нет. Тест `src/plerdy.test.ts`, verify.sh.

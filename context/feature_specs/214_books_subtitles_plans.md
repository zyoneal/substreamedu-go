# Книги, субтитры и тарифы

Владелец попросил перевести в новый дизайн все страницы, которые ещё остались без него (26.12.2026). Здесь `/books`, `/books/:bookId`,
`/subtitles`, `/subtitles/:fileId`, `/subtitles-demo` и `/subscribe`.

## Поведение
1. `/books` это полка с объёмными томами в зелёной комнате. Толщина тома зависит от длины книги, закладка показывает, сколько прочитано.
   Нажатый том поворачивается обложкой, второе нажатие или «Читать» открывает книгу. Стрелки ходят по полке. Уровень хранится в адресе
   (`?level=B1`). Свой EPUB или TXT выбирают кнопкой или бросают на страницу: он падает на полку. Вторая загрузка не начнётся, пока идёт первая.
2. Книга для чтения объёмная: видны доски переплёта и две стопки страниц, левая растёт, правая тает. Закладки сбоку это главы (до 9), дальше
   остаётся окно содержания. Текст делится по измеренной странице, поэтому страница не прокручивается внутри. Свет в комнате можно погасить.
   Место чтения сохраняется и находится, даже если окно или размер букв стали другими.
3. `/subtitles`: файлы это грани объёмного барабана, на передней выбранный. Поиск, кнопки и стрелки поворачивают барабан, нажатие на переднюю
   грань открывает файл. Пока файлы читаются или отправляются, барабан крутится. Есть состояния: файлов нет, ничего не найдено, ошибка с повтором.
4. Перед удалением файла или своей книги страница спрашивает. Сохранённые из файла слова остаются в словаре.
5. `/subtitles/:fileId`: длинная объёмная плита с текстом, слева имя файла. Перевод и сохранение слов работают как раньше. Строки файла
   выводятся как текст, а не как HTML: раньше разметка из чужого файла субтитров могла выполниться.
6. `/subscribe`: пока цены выключены, всё, что умеет сайт, лежит стопкой, а сверху блок «$0». С ценами (`REACT_APP_ENABLE_PRICING=true`) каждый
   месяц Premium это блок за $10 рядом с одним блоком за $100. Ползунок меняет число месяцев, на десятом блоки равны. Цены, ссылки на
   оплату и промокод прежние.
7. Объём есть с первого кадра: только движение, без прозрачности (`solids.test.ts`). `prefers-reduced-motion`: без движения.
8. Проверяются 1440×744, 1440×900, 1024×768, 768×1024, 500×707, 390×844, 360×640. Тексты есть на всех 8 языках.

## Устройство
- Общее для трёх страниц: `components/shared/RoomPage.module.css` (панель слева и её элементы), `components/shared/useFileDrop.ts`.
- `BooksPage/shelf/` (полка), `BooksPage/reader/` (тело книги и её размер), `SubtitlesPage/reel/` (барабан), `Subscribe/pile/` (блоки).
- `PageFlip` получил необязательные `base`, `navStart`, `navEnd`. `paginateBook` принимает размер страницы в строках третьим аргументом.
- Попутно исправлен красный CI в main: в кабинете учителя нажатие «Готово» сразу после отправки задания могло потеряться
  (`TeacherAssignments.tsx`), из-за этого же падал `TeacherWorkspace.test.tsx`.
- CSS 3D без WebGL. Бэкенд, контракты и `package.json` не меняются.
- Порядок CSS-файлов в готовой сборке не задан: правило страницы, которое меняет общее из `RoomPage.module.css`, должно быть сильнее его.

## Allowed files
- `context/feature_specs/214_books_subtitles_plans.md`
- `context/progress_tracker.md`
- `DESIGN.md`
- `PROJECT_OVERVIEW.md`
- `substreamedu-frontend/src/components/BooksPage/**`
- `substreamedu-frontend/src/components/SubtitlesPage/**`
- `substreamedu-frontend/src/components/SubtitleViewer/**`
- `substreamedu-frontend/src/components/Subscribe/**`
- `substreamedu-frontend/src/components/LessonPage/TeacherAssignments.tsx`
- `substreamedu-frontend/src/components/LessonPage/TeacherWorkspace.test.tsx`
- `substreamedu-frontend/src/components/shared/RoomPage.module.css`
- `substreamedu-frontend/src/components/shared/RoomPage.test.ts`
- `substreamedu-frontend/src/components/shared/useFileDrop.ts`
- `substreamedu-frontend/src/components/ui/PageFlip.tsx`
- `substreamedu-frontend/src/components/ui/PageFlip.module.css`
- `substreamedu-frontend/src/components/VideoPage/hall/solids.test.ts`
- `substreamedu-frontend/src/routes/pageRooms.ts`
- `substreamedu-frontend/src/routes/pageRooms.test.ts`
- `substreamedu-frontend/src/locales/**`
- `substreamedu-frontend/src/styles/tokens.css`

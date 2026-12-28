# Управление плеером и чтение субтитров

## Задача
После выбора видео легко вернуться на несколько секунд, разобрать фразу и перейти к следующей. Сохранить подсветку комнаты, объёмные субтитры, открытый по умолчанию текст из рабочей версии, перевод, полноэкранный просмотр и выход к выбору видео. Без элементов поверх обычного кадра.

## Критерии
- Одна перемотка на жест. Стрелки, Home и End на шкале управляют только ей. Пробел на кнопках управляет ими, вне элементов сохраняются горячие клавиши. Доступны короткие переходы назад и вперёд, время и длительность, в том числе на телефоне.
- Инструменты для разбора фраз собраны отдельно от просмотра. Для видео без дорожки доступны поиск и отдельный выбор SRT/VTT, при загрузке виден статус. Файл применяется в плеере сразу, гость может открыть его без отправки на сервер. Для вошедших сохранить добавление файла в библиотеку, для YouTube сохранить прежнее поведение. Ошибка чтения не оставляет плеер в состоянии загрузки.
- Компактные экраны и альбомная ориентация сохраняют доступ к шкале и паузе. Видны фокус, состояние переключателей и текст во время воспроизведения. Проверить стили со сниженной анимацией и обычное движение.
- Проверить локальное видео с субтитрами и без них, встроенный плеер на тестовых данных, клавиатуру, касания, полный экран и 8 языков. Запустить тесты, проверку типов, verify.sh, smoke и e2e. Контракты и сервисы не менять.

## Allowed files
- `context/feature_specs/221_player_controls.md`
- `substreamedu-frontend/src/components/VideoPage/VideoPlayer.tsx`
- `substreamedu-frontend/src/components/VideoPage/room/**`
- `substreamedu-frontend/src/components/VideoPage/hooks/useVideoKeyboardShortcuts*.ts`
- `substreamedu-frontend/src/components/VideoPage/hooks/useVideoSubtitles*.ts`
- `substreamedu-frontend/src/components/VideoPage/components/VideoControlsOverlay*.tsx`
- `substreamedu-frontend/src/components/VideoPage/components/SubtitleSelectionBar*.tsx`
- `substreamedu-frontend/src/components/VideoPage/components/VideoPlayerHeader.test.tsx`
- `substreamedu-frontend/src/components/Header.module.css`
- `substreamedu-frontend/src/locales/roomTranslations.ts`

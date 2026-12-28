# Выбор видео для занятия

## Задача
На /videos можно вставить ссылку, продолжить просмотр или начать занятие с одного из предложенных видео. Сохранить красный фон YouTube из текущей рабочей версии, объёмные экраны, поворот субтитра, варианты со своим файлом и Google Drive.

## Критерии
- Ссылку можно вставить с клавиатуры или из буфера. Если чтение недоступно, поле остаётся в фокусе и объясняет, что делать. Ответ буфера не затирает введённый вручную текст. Понятные ошибки у обоих полей. При смене источника сохраняется черновик.
- Показать уровень и описание урока, для недавнего видео время и прогресс при наличии длительности. Явная отметка времени из вставленной ссылки имеет приоритет перед историей. Переключение экрана не теряет фокус и не прячет подпись под иконкой воспроизведения.
- Переход между вводом ссылки и рекомендациями работает с клавиатуры. Сохранить стрелки, свайп, выбор файла и перетаскивание, переход к плееру, маршруты и работу с группами. Повторные нажатия не сбивают поворот субтитра.
- Проверить русскую и остальные семь локалей на телефоне и компьютере, контраст, сокращённое движение, отсутствие обложек, ошибки, переход к плееру. Проверки компонентов, типы, verify.sh, smoke и e2e. Контракты, история хранения и сам плеер не меняются.

## Allowed files
- `context/feature_specs/225_video_selection.md`
- `substreamedu-frontend/src/components/VideoPage/hall/**`
- `substreamedu-frontend/src/components/VideoPage/VideoPage.test.tsx`
- `substreamedu-frontend/src/components/VideoPage/components/YouTubeUrlInput.tsx`
- `substreamedu-frontend/src/components/VideoPage/components/GoogleDriveButton.tsx`
- `substreamedu-frontend/src/components/VideoPage/components/GoogleDriveButton.test.tsx`
- `substreamedu-frontend/src/components/VideoPage/components/VideoLinkField.tsx`
- `substreamedu-frontend/src/locales/hallTranslations.ts`
- `substreamedu-frontend/src/styles/tokens.css`

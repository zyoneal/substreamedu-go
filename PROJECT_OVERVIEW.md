# SubStreamEdu: полный обзор проекта и всех функций

> Документ составлен по прямому анализу исходного кода (Go-микросервисы, SQL-миграции, React-фронтенд, инфраструктурные конфиги). Архитектурные детали: [README.md](README.md), [context/project_overview.md](context/project_overview.md), [context/architecture.md](context/architecture.md).

---

## 1. О проекте

**SubStreamEdu** (`substreamedu.com`) — платформа для изучения иностранных языков по живому контенту: видео (YouTube, фильмы, локальные файлы, Google Drive), песням, субтитрам, книгам (EPUB/TXT) и произвольным текстам.

### Главная механика
1. **Погружение и выделение**: пользователь смотрит видео, слушает песню или читает текст/книгу.
2. **Выделение слов и фраз**: на всех экранах чтения/просмотра (`SubtitleOverlay`, `SubtitleViewer`, `SongSearchPlayer`, `TextPasteHighlighter`, `BookContent`) работает выделение **как отдельных слов, так и целых фраз** через `window.getSelection()` (события `onMouseUp` / `onTouchEnd`).
3. **Контекстный перевод и сохранение**: выделенный фрагмент автоматически отправляется на перевод с полным предложением-контекстом; по нажатию «Сохранить» создаётся запись в словаре (с привязкой к ресурсу, а для видео — ещё и к таймкоду `timestamp_sec` и ссылке `source_url`).
4. **Двустороннее интервальное повторение (FSRS v4)**: для каждого сохранённого слова/фразы создаётся пара карточек:
   - **Recognition (Type 0, $L_2 \to L_1$)**: дано слово + контекст → вспомнить перевод.
   - **Production (Type 1, $L_1 \to L_2$)**: дан перевод/определение + предложение с пропуском (`_____`) → вспомнить целевое слово.
5. **Кросс-платформенность**: повторять карточки можно как в веб-приложении (`/learning`), так и в Telegram-боте (утренняя рассылка в 09:00 + команды + озвучка).

---

## 2. Архитектура и базы данных

```mermaid
graph LR
    Browser["Браузер (React SPA)"] --> Caddy["Caddy TLS"]
    Caddy --> GW["Gateway :8080"]
    GW --> IAM["IAM :3002"]
    GW --> DICT["Dictionary :3003"]
    GW --> MEDIA["Media :3004"]
    GW --> NOTIF["Notification :3005"]
    TG["Telegram"] --> NOTIF
    DICT -->|"Outbox → Kafka: word-reviewed-events"| NOTIF
    IAM --> PG[("PostgreSQL")]
    DICT --> PG
    MEDIA --> PG
    NOTIF --> PG
    GW --> Redis[("Redis")]
    DICT --> Redis
```

| Сервис | Роль | Таблицы БД (из миграций) |
|---|---|---|
| `substreamedu-frontend` | React 18 + TypeScript SPA, тема Cinematic Espresso, `react-intl` (`en.json`) | — (`localStorage` для книг, недавних видео, гостевого лимита) |
| `substreamedu-gateway-go` | Единая точка входа (`:8080`), реверс-прокси | — (Redis для кэша и отозванных токенов) |
| `substreamedu-iam-service-go` | Пользователи, авторизация, JWT, квоты, промокоды, аналитика (`:3002`, `sse_iam`) | `sse_user` (`role`, `is_premium`, `translation_count`, `saved_words_count`, `telegram_token`), `analytics_events` |
| `substreamedu-dictionary-service-go` | Словарь, карточки FSRS/SM-2, AI, уроки, экспорт (`:3003`, `substreamedu_dictionary`) | `dictionary` (`category`, `timestamp_sec`, `source_url`), `review_log`, `user_srs_parameters`, `outbox_events`, `lessons`, `global_phrase_categories` |
| `substreamedu-media-service-go` | Субтитры, YouTube, музыка/тексты песен, SubDL (`:3004`, `substreamedu_media`) | `subtitle` |
| `substreamedu-notification-service-go` | Telegram-бот, утренняя рассылка, Kafka-консьюмер (`:3005`) | `telegram_users`, `bot_sessions` |

---

## 3. Все функции фронтенда (`substreamedu-frontend`)

### 3.1 Навигация и общие механизмы (`Header`, `App`, `routes`)
- **Верхнее меню и мобильное меню (`Header`)**: ссылки на Видео (`/videos`), Песни (`/songs`), Книги (`/books`), Тексты (`/text-paste`), Субтитры (`/subtitles`), Словарь (`/dictionary`), Обучение (`/learning`), Telegram-бот (`/telegramBot`), Админка (`/admin`, только `SYSTEM_ADMIN`), Вход (`/login`) / Выход.
- **Выбор языковой пары (`LanguageContext`, `LanguageSelector`)**: изучаемый язык и родной язык пользователя.
- **Гостевой лимит (`GuestLimitService`)**: без регистрации доступно до `15` переводов (`DEFAULT_GUEST_TRANSLATION_LIMIT`, переопределяется `REACT_APP_GUEST_TRANSLATION_LIMIT`); при превышении открывается `PremiumLimitModal`.
- **Автосохранение после входа (`usePendingWordAutoSave`)**: если гость нажал «Сохранить» и ушёл на `/login`, после авторизации отложенное слово автоматически сохраняется в словарь.
- **Демо-маршруты без регистрации**: `/demo`, `/youtube-demo`, `/movies`, `/songs-demo`, `/texts-demo`, `/subtitles-demo`, `/dictionary-demo`, `/review-demo`.
- **Заглушка для встроенного браузера TikTok (`/tt`)**: экран с инструкцией нажать три точки и «Открыть в браузере» + кнопка «Continue to site».
- **Технические компоненты**: определение региона (`RegionService`), сбор продуктовых событий (`AnalyticsService`), `SEO`, `ErrorBoundary`, `ScrollToTop`, `NotFoundPage` (`*`), `LoadingPage`.

### 3.2 Главная и Дашборд (`HomePage`, `DashboardPage`)
- **`HomePage` (`/`, для гостей)**:
  - `HeroCinemaPlayer` и `ScrollingTextWall` (анимированная стена текста);
  - интерактивная демо-секция (`HomeInteractiveDemoSection`) и демо-модалка (`HomeDemoModal`);
  - секция тарифов (`HomePricingSection`), отзывы и FAQ (`HomeReviewsFaqSection`).
- **`DashboardPage` (`/dashboard` и `/` для вошедших)**:
  - **Телеметрия (`DashboardTelemetryCards`)**: всего слов, на повторение сегодня, текущая серия дней (streak), прогресс;
  - **Карточки форматов обучения (`DashboardFormatCards`)**: быстрые переходы в видео, музыку, книги, тексты, субтитры, повторение;
  - **Модалки**: приветственное окно (`WelcomeModal`) и «Поделиться серией» (`StreakShareModal`).

### 3.3 Интерактивный видеоплеер (`VideoPage`, `/videos`, `/movies`, `/demo`)
- **Комната просмотра** (`VideoPage/room/`, Spec 202): свет гаснет во время просмотра и загорается на паузе; субтитр это брусок под видео, который поворачивается к переводу; на таймлайне отмечены фразы с сохранёнными словами.
- **Выбор источника видео**:
  - вставка ссылки YouTube (`YouTubeUrlInput`) с валидацией;
  - зал экранов (`hall/VideoHall`, Spec 201): ссылка, недавние и стартовые видео стоят объёмными экранами;
  - открытие локального видеофайла (`FilePanel`, можно бросить файл в любое место страницы) — поддерживаются MP4, WebM, MKV и др. (`videoMimeTypes.ts`);
  - импорт из Google Drive (`GoogleDriveButton`, `GoogleDriveService`);
  - каталог фильмов с готовыми субтитрами (`FilmSelectionModal`);
  - видео для старта (`curatedVideos.ts`) и рекомендованные каналы (`Channels`);
  - история недавних видео (`useRecentVideos`).
- **Субтитры и их обработка**:
  - парсинг `.srt` / `.vtt` (`srtParser.ts`) и **извлечение дорожек субтитров прямо из MKV-файлов в браузере** (`mkvSubtitleExtractor.ts`);
  - очистка субтитров от артефактов (`subtitleCleaner.ts`) и склейка разорванных строк в целые предложения (`subtitleSentenceStitcher.ts`);
  - поиск и загрузка субтитров для фильмов через внешнюю базу SubDL (`SubtitleSearchModal`, кнопка в `SubtitleSelectionBar`);
  - поиск по тексту субтитров (`useSubtitleSearch`);
  - привязка сохранённых слов к точному таймкоду (`timestamp_sec`) и URL видео (`source_url`).
- **Контролы плеера и режимы тренировки аудирования (`VideoControlsOverlay`)**:
  - **Верхняя панель**: кнопка **Grammar Index** (индекс грамматики видео), **Show/Hide Subtitles** (вкл/выкл субтитры), **Blur Subtitles** (размытие субтитров для тренировки на слух), **Subtitle Delay -2s** (задержка субтитров на 2 секунды для аудирования), **Repeat 3x** (повтор текущего субтитра 3 раза подряд), **Skip Silence 2x** (ускорение воспроизведения до 2x в паузах без речи/субтитров);
  - **Нижняя панель**: Play/Pause, шкала перемотки (seek bar с drag/touch), кнопка и ползунок громкости + Mute/Unmute, Fullscreen.
- **Горячие клавиши плеера (`useVideoKeyboardShortcuts`)**:
  - `Space` — Play / Pause;
  - `ArrowLeft` / `ArrowRight` — перемотка на `-4` / `+4` секунды;
  - `T` — переключение режима `MaxFit` (театральное заполнение экрана);
  - `Escape` — закрытие всплывающего перевода.
- **Выделение слов/фраз и всплывающее окно (`SubtitleOverlay`, `VideoTranslationPopover`)**:
  - выделение любого слова или фразы мышью/тачем (`window.getSelection()`);
  - перевод в контексте: общий для всех страниц попап `TranslationPopover` (Spec 204), объёмный брусок поворачивается от слова к переводу, рядом куб сохранения (`onSaveToDict`), на листе озвучка (TTS, `useTTS`), другие значения, пример и история встреч;
  - **Грамматика**: локальный детектор грамматических конструкций (`grammarDetector.ts`), модалки `GrammarSpotlightModal` (разбор конкретной фразы через AI) и `VideoGrammarIndexModal` (все найденные конструкции в видео);
  - **Lesson Studio (`LessonStudioModal`)**: генерация интерактивного плана урока по видео (через AI) с сохранением и получением публичной ссылки;
  - **Reel Generator (`ReelGeneratorModal`)**: встроенный генератор вертикальных видео-клипов (Reels/Shorts/TikTok) с субтитрами: выбор темы (`classic-cyan`, `cinematic-gold`, `minimal-dark`), режима кадрирования (`cinema-focus` и др.), включение направляющих интерфейса TikTok (`showTikTokGuides`), кнопки Play/Pause, Restart и скачивание готового файла (`.mp4` / `.webm`);
  - онбординг-подсказки (`OnboardingGuideBar`) и уведомления о статусе (`StatusNotification`).

### 3.4 Библиотека и просмотр субтитров (`SubtitlesPage`, `SubtitleViewer`)
- **`SubtitlesPage` (`/subtitles`)**: файлы субтитров на гранях объёмного барабана (`SubtitleReel`, Spec 214): поиск, загрузка, удаление, переход к просмотру.
- **`SubtitleViewer` (`/subtitles/:fileId`)**: чтение всех реплик субтитров с выделением слов и фраз (`window.getSelection()`), контекстным переводом и сохранением в словарь.

### 3.5 Песни и тексты песен (`SongsPage`, `/songs`)
- **`SongSearchPlayer`** (Spec 203): песни по уровням и найденные песни стоят объёмным эквалайзером (`SongKeys`), нажатие сразу открывает песню (`SongRoom`): видео YouTube рядом с текстом, перевод слова по нажатию и фразы по выделению, сохранение в словарь. Поиск и тексты идут через `EnhancedSongSearchService`.

### 3.6 Произвольные тексты (`TextPasteHighlighter`, `/text-paste`)
- вставка или набор любого своего текста на листе печатной машинки (Spec 211);
- **AI-генерация текста по уровню CEFR** (`A1`–`C1`) с опциональной темой: уровни это клавиши машинки, предыдущий текст можно вернуть;
- выделение слов и фраз (`useWordTranslation.ts`), перевод, сохранение в словарь; слова из словаря напечатаны красным (`findKnownWords`).

### 3.7 Читалка книг (`BooksPage`, `/books`, `/books/:bookId`)
- **`BooksCatalogPage`**: загрузка и парсинг `.epub` и `.txt` прямо в браузере (`epubParser.ts`, `txtParser.ts`), локальное хранение в браузере (`bookStorage.ts`), полка с объёмными томами (`BookShelf`, Spec 214), первой выбрана последняя читаемая книга.
- **`BookReaderPage`**: объёмная книга (`BookBody`), чтение по главам, окно оглавления (`ChapterDrawer`), изменение размера шрифта (`14px`–`26px`), кнопки «Previous Chapter» / «Next Chapter» / «Complete Book», расчёт прогресса в %, выделение слов и фраз (`BookContent`, `window.getSelection()`) для перевода и сохранения.

### 3.8 Словарь (`DictionaryPage`, `DictionaryItemsPage`)
- **`DictionaryPage` (`/dictionary`)**:
  - 3 вкладки-режима просмотра (`role="tablist"`): **Resources (groups)**, **AI Categories (categories)**, **All Words (words)**;
  - фильтрация по типу источника: `All`, `YouTube`, `Movies`, `Texts`, `Lyrics`;
  - поиск и пагинация (`DictionaryPagination`);
  - кнопки **Import** (`DictionaryImportModal` — массовый импорт) и **Export** (CSV / Anki);
  - карточка ресурса (`DictionaryResourceCard`) и карточка слова (`DictionaryWordCard`), редактирование (`DictionaryEditModal`) и удаление.
- **`DictionaryItemsPage` (`/dictionary/resources/:resourceName`)**:
  - стена слов: каждый брусок показывает английский и по нажатию перекатывается к переводу, рядом открываются сведения о слове;
  - кнопки: поворот всей стены, практика только этой коллекции, **Shuffle**, **Export Anki** (`.apkg`), соседнее слово, озвучка **TTS**, удаление.

### 3.8a Классы (`GroupsPage`, `/groups`)
- Каждый класс стоит объёмной скамьёй с названием, на ней фигуры участников (Spec 206); нажатие открывает класс (`GroupDetailPage`). Вход по коду учителя и создание класса на этой же странице, без окон.
- Страница класса (Spec 207): участники на скамье перед доской, задания-скамьи с теми, кто сдал, слова кирпичами, список учеников; доска открывается по `?view=board`.
- Аккаунт (Spec 208, `/profile`): посетитель на своей скамье, рядом его слова и переводы; имя и фото меняются без окна. `/telegramBot`: время напоминания на объёмных часах.

### 3.9 Повторение карточек и практика (`LearningPage`, `/learning`)
- **Фильтры сессии (`SessionFilterBar`)**: фильтр по типу карточки (`All` / `Recognition` / `Production`), по ресурсу (`select`), по AI-категории (`select`), кнопка сброса фильтров.
- **Флешкарточки (`Flashcards`, `Flashcard`)**:
  - показ лицевой стороны → переворот (показ ответа, транскрипции, примера, картинки) → оценка **Again** / **Good** (бэкенд поддерживает также Hard / Easy);
  - навигация назад/вперёд (`prevCard`, `nextCard`);
  - **горячие клавиши (`useFlashcardsKeyboard`)**: `Space` / `Enter` (перевернуть/далее), `ArrowLeft` / `ArrowRight` (назад/вперёд), `1` (Again), `2` (Good);
  - **чекпоинт сессии**: промежуточный экран с количеством пройденных карточек и кнопками **Continue** / **Finish Early**;
  - **пост-сессия**: автоматическая AI-генерация связной истории из пройденных слов + итоговое резюме сессии.
- **Активная практика (`ActivePractice`)**:
  - режим **Gap Fill (`gap_fill`)**: вставка пропущенного слова, переключение ввода между **текстовым полем (`type`)** и **выбором из 4 вариантов (`options`, перемешивание Fisher-Yates)**;
  - режим **Sentence Builder (`sentence_builder`)**: составление своего предложения с целевым словом и **AI-проверка предложения** (`evaluate-sentence`) с обратной связью.

### 3.10 Уроки преподавателя (`LessonPage`, `/lesson/:shareToken`)
- **`StudentLessonPage`**: публичный просмотр сгенерированного и расшаренного урока по токену (без необходимости авторизации в роли создателя).
- **`LessonLibraryPage`** (`/teacher`, `/lessons`): уроки преподавателя как стопка книг; урок создаётся из видео в плеере, здесь правка, назначение классу, проверка работ.

### 3.11 Привязка Telegram, Подписка и Админка
- **`TelegramBotPage` (`/telegramBot`)**: генерация/отображение токена привязки и инструкция подключения бота.
- **`SubscribePage` (`/subscribe`)**: тарифы объёмными блоками (`pile/`, Spec 214) с описанием (`PlanCard`), поле и кнопка активации промокода (`PromoSection`).
- **`LoginPage` (`/login`)**: вход по email (запрос OTP → ввод кода) и через Google OAuth2.
- **`AdminDashboard` (`/admin`)**:
  - путь от визита до сохранённого слова: четыре скамьи, 10 фигурок это все посетители; ниже активация и возвращение, кнопка обновления;
  - `UserList`: поиск по email, вкладки «Все», Premium и «Больше всего слов» (топ-10), сортировка, пагинация, переключение роли/Premium;
  - `EventLog`: сворачиваемый список последних событий с фильтром по типу;
  - сброс SRS-прогресса.

---

## 4. Все функции бэкенда (микросервисы)

### 4.1 API Gateway (`substreamedu-gateway-go`, `:8080`)
- **Маршрутизация**: `/api/auth`, `/api/users`, `/api/admin` (и `/auth`, `/users`) → IAM; `/api/dictionary`, `/api/subtitles/generate-text` → Dictionary; `/api/subtitles`, `/api/lyrics`, `/api/youtube` → Media; `/api/notifications` → Notification.
- **Middleware-цепочка**: `SecurityHeaders` → `RateLimit` (`600 req/min`) → `BlockInternalRoutes` (блокирует `/internal` снаружи) → `TokenRevocation` (проверка отозванных JWT в Redis) → `Cache` (кэш ответов в Redis) → `BodyLimit` → `Gzip` → `CircuitBreaker` на апстримы.
- **Наблюдаемость**: OpenTelemetry-трейсинг, `/health`, `/actuator/health|info|prometheus`, `pprof` под `/gateway/debug/pprof/`.

### 4.2 IAM Service (`substreamedu-iam-service-go`, `:3002`)
| Метод | Путь | Функция и логика |
|---|---|---|
| `POST` | `/auth-service/auth/login` | Генерация и отправка OTP-кода на email (`MailService`), кэш OTP, rate limit |
| `POST` | `/auth-service/auth/verify` | Проверка OTP, создание/поиск пользователя, выдача JWT (HS256/RS256) |
| `POST` | `/auth-service/auth/google` | Верификация Google ID Token, вход/регистрация, выдача JWT |
| `POST` | `/auth-service/auth/promo` | Активация промокода (`STREAMLEARN`, `MPVOL5`) → включает `isPremium` (JWT обязателен) |
| `POST` | `/auth-service/auth/events` | Сохранение аналитических событий в `analytics_events` |
| `GET` | `/auth-service/users/:userId` | Детали пользователя |
| `GET` / `PATCH` | `/auth-service/admin/users`, `/admin/users/:userId` | Админ: список пользователей (поиск, фильтр `isPremium`, сортировка), обновление роли и статуса |
| `GET` | `/auth-service/admin/analytics` | Админ: отчёт по аналитике |
| `GET` / `POST` | `/auth-service/auth/internal/user/:userId/usage[/increment\|/decrement]` | Внутренний (`INTERNAL_SERVICE_KEY`): чтение и атомарное обновление `translation_count` / `saved_words_count` |
| `GET` | `/auth-service/auth/internal/user/by-telegram-token/:token` | Внутренний: поиск пользователя для привязки Telegram-бота |

### 4.3 Dictionary Service (`substreamedu-dictionary-service-go`, `:3003`)

**Квоты и лимиты**:
- бесплатный тариф: `translationLimit = 100` переводов, `savedWordsLimit = 50` сохранённых слов (проверяются и инкрементируются/декрементируются через IAM);
- экспорт: `ErrExportLimitExceeded` — максимум `2,500` карточек за один экспорт;
- мутирующие маршруты защищены JWT (`userId` только из токена) и middleware идемпотентности.

**Словарь и категории**:
- `POST /dictionary/translated` — сохранение слова/фразы (дедупликация в рамках ресурса, создание пары Recognition + Production, сохранение `timestamp_sec` и `source_url`);
- `POST /dictionary/import` — массовый импорт;
- `PATCH /dictionary/items/:id` — редактирование;
- `DELETE /dictionary/resources/:name/items/:id`, `DELETE /dictionary/resources/:name` — удаление слова или ресурса (с уменьшением `saved_words_count` в IAM);
- `GET /dictionary/resources`, `/resources/items`, `/resources/items/light`, `/resources/:name/items` — чтение словаря;
- `GET /dictionary/categories`, `/categories/:category/items`, `POST /dictionary/categorize` — пакетная AI-категоризация фраз с общим кэшем `global_phrase_categories` и эвристическим fallback (`CategorizePhrasesHeuristic`);
- `GET /dictionary/random` — случайное слово.

**Интервальное повторение (FSRS v4 + SM-2)**:
- `GET /dictionary/srs/today` — дневная очередь (`SessionLimit = 50`, `DefaultMaxNewWords = 15` новых слов = 30 карточек); флаг `SRS_GATE_PRODUCTION_CARDS` скрывает Production-карточку, пока не освоена Recognition-пара;
- `POST /dictionary/srs/today/refresh` — сброс кэша и пересчёт дневной очереди;
- `POST /dictionary/item/:id/review2` — оценка по **FSRS v4** (`MaxIntervalDays = 365`, оценки Again/Hard/Good/Easy, детектор «пиявок» `updateLeechDetection` + событие `LeechDetectedEvent`); в коде также присутствует `SM2Engine`;
- `GET /dictionary/srs/stats`, `GET /dictionary/streak` — статистика и серия дней;
- **Outbox + Kafka**: запись в `outbox_events` в той же транзакции → `OutboxProcessor` публикует в Kafka-топик `word-reviewed-events`; также запущен Kafka-консьюмер с пересылкой ошибок в `-dlq`.

**AI-функции** (цепочка DeepSeek → Groq → Gemini с retry, circuit breaker и локальными алгоритмическими fallback-ами):
- `POST /dictionary/translation/prod` — контекстный перевод;
- `POST /dictionary/generate-text`, `POST /subtitles/generate-text` — генерация текста под уровень CEFR;
- `POST /dictionary/generate-cohesive` — связный рассказ по словам пользователя;
- `POST /dictionary/generate-questions` — вопросы к тексту;
- `POST /dictionary/practice/generate-exercises`, `/practice/evaluate-sentence` — генерация упражнений и проверка предложений (с алгоритмическим fallback `generateAlgorithmicExercises`);
- `POST /dictionary/grammar/analyze` — разбор грамматики (с локальным fallback `getGrammarFallback`);
- `POST /dictionary/session-summary` — итог сессии;
- `GenerateLeechAid` — мнемоническая помощь для трудных слов; подбор/загрузка картинок (`NounProjectService`, `vocabulary_image_downloader.go`).

**Уроки, экспорт, админка**:
- `POST /dictionary/lessons/generate` (с fallback `generateAlgorithmicLessonPlan`), `POST /dictionary/lessons`, `GET /lessons/my`, `DELETE /lessons/:id`, `GET /lessons/share/:shareToken`;
- `GET /dictionary/export/csv|anki`, `/resources/:name/export/csv|anki`;
- `GET /dictionary/admin/users/top-words`, `/admin/users/:userId/overview`, `POST /admin/users/:userId/reset-srs`, `/admin/reset-srs-global`.

### 4.4 Media Service (`substreamedu-media-service-go`, `:3004`)
| Метод | Путь | Функция |
|---|---|---|
| `GET` | `/media-service/youtube/search`, `/youtube/video/:videoId`, `/youtube/info`, `/youtube/clip/:videoId` | Поиск видео, метаданные и клипы YouTube |
| `GET` | `/media-service/subtitles`, `/subtitles/:name`, `/subtitles/video/:name` | Библиотека субтитров (таблица `subtitle`) |
| `GET` | `/media-service/subtitles/youtube/:videoId` | Транскрипт/субтитры YouTube-видео |
| `GET` | `/media-service/subtitles/public/media/:slug` | Статичные публичные субтитры (`embed.FS`) |
| `GET` | `/media-service/subtitles/external/search`, `/external/download/:id` | Поиск и скачивание субтитров с SubDL |
| `POST` / `DELETE` | `/media-service/subtitles/upload`, `/subtitles/:name` | Загрузка (парсер SRT/VTT) и удаление субтитров (JWT) |
| `GET` | `/media-service/lyrics` | Поиск текстов песен |
| `POST` | `/media-service/ai/generate` | Генерация текста через DeepSeek (JWT) |
| `GET` | `/media-service/subtitles/admin/users/:userId/media-stats` | Админ: медиа-статистика пользователя |

### 4.5 Notification Service — Telegram-бот (`substreamedu-notification-service-go`, `:3005`)
- **Команды**:
  - `/start [token]` — привязка аккаунта (проверка токена в IAM, сохранение в `telegram_users`);
  - `/review` — сессия повторения на сегодня (Recognition и Recall с пропуском `_____`);
  - `/random_word` — случайное слово (блокируется, если уже идёт активная сессия);
  - `/show_progress` — статистика: streak, всего слов, новых, в изучении, на сегодня.
- **Утренняя рассылка (`StartDailyReviewJob`)**:
  - ежедневно в **09:00** по `TZ` (по умолчанию `Europe/Kyiv`);
  - **startup catch-up**: если сервис запущен после 09:00 и маркер `daily_review_YYYY-MM-DD` в `bot_sessions` отсутствует — запускает рассылку сразу;
  - 3 попытки выборки пользователей с exponential backoff + full jitter, bulkhead `maxConcurrentReviews = 10`;
  - сообщение `🌅 Good morning! You have *N words* to review today.` + streak и автоматический старт сессии.
- **Интерактив карточки**:
  - `👁️ Show Answer` (`show_answer_<id>`) → ответ, картинка (`ImageURL`, если есть), голосовое произношение через Google Translate TTS;
  - `😞 Forgot` (`rate_forgot_<id>`) и `😊 Remember` (`rate_remember_<id>`) → фиксация ответа в Dictionary Service; при `forgot` или `RepeatInSession` карточка добавляется в конец текущей сессии;
  - защита от устаревших нажатий;
  - персистенция сессий в `bot_sessions` (TTL 2 часа) — при `/review` или перезапуске сессия возобновляется с текущего индекса (`🔄 Resuming review...`);
  - финал сессии: точность (%) и текущий streak.
- **Kafka-консьюмер**: подписка на события повторений с DLQ (`-dlq`).

---

## 5. Инфраструктура, мониторинг и процессы

- **Контейнеризация и деплой**: `docker-compose.yml` (16 сервисов, 4 сети), Distroless non-root образы, `deploy.sh` (атомарный symlink для статики фронтенда + hot-reload Caddy), `start.sh`, `Caddyfile`, `k8s/`.
- **Наблюдаемость**: `/actuator/health|info|prometheus`, сбор метрик пулов БД каждые 15 секунд, Prometheus, Grafana (`go-runtime.json`), Loki + Promtail, Jaeger (OpenTelemetry).
- **БД и качество**: `init-db/01-init.sh`, версионированные миграции, `Makefile` и `./verify.sh` (anti-tamper, проверка scope спецификаций в `context/feature_specs/`, Go vet/tests, TS `tsc` и Jest-тесты), `.harness/`, `.agents/`, `.autopilot/`.

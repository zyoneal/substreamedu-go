import enMessages from './en.json';

export type HomeLocale = 'en' | 'uk' | 'ru' | 'pl' | 'es' | 'de' | 'pt' | 'tr';

const SUPPORTED_HOME_LOCALES: readonly HomeLocale[] = [
  'en',
  'uk',
  'ru',
  'pl',
  'es',
  'de',
  'pt',
  'tr',
];

function matchHomeLocale(tag: string | undefined): HomeLocale | null {
  if (!tag) return null;
  const primary = tag.trim().toLowerCase().split(/[-_]/)[0];
  if ((SUPPORTED_HOME_LOCALES as readonly string[]).includes(primary)) {
    return primary as HomeLocale;
  }
  return null;
}

/**
 * Resolves the UI locale from the user's browser language preferences
 * (`navigator.languages` in priority order, then `navigator.language`).
 * Falls back to `'en'` when no supported language matches.
 */
export function resolveBrowserLocale(
  languages?: readonly string[],
  language?: string,
): HomeLocale {
  const candidates: string[] = [];

  if (languages && languages.length > 0) {
    candidates.push(...languages);
  } else if (typeof navigator !== 'undefined' && Array.isArray(navigator.languages)) {
    candidates.push(...navigator.languages);
  }

  if (language) {
    candidates.push(language);
  } else if (typeof navigator !== 'undefined' && typeof navigator.language === 'string') {
    candidates.push(navigator.language);
  }

  for (const tag of candidates) {
    const matched = matchHomeLocale(tag);
    if (matched) return matched;
  }

  return 'en';
}

const HOME_TRANSLATIONS: Record<HomeLocale, Record<string, string>> = {
  en: {
    signIn: 'Sign In',
    'homePage.seo.title': 'Learn English from Content You Love | SubStreamEdu',
    'homePage.seo.description':
      'Learn English with movies, YouTube, music, and books. Blur subtitles, delay text by two seconds, and highlight any phrase to translate in context.',
    'homePage.hero.title': 'Learn English from content you love.',
    'homePage.hero.subtitle':
      'Listen to native speech before reading. Blur subtitles, delay text by two seconds, and highlight any phrase to translate in context.',
    'homePage.hero.ctaPrimary': 'Try with a YouTube video',
    'homePage.hero.metaBeta':
      'Free during open beta — unlimited translations and dictionary saves.',
    'homePage.hero.metaLimits': 'Includes 100 free contextual translations on signup.',
    'homePage.promo.ch1.title': 'Instant Phrase Translation',
    'homePage.promo.ch1.desc':
      'Highlight any phrase in movie or YouTube subtitles and save it in one click.',
    'homePage.promo.ch2.title': 'Smart Listening Controls',
    'homePage.promo.ch2.desc':
      'Blur subtitles until hover, delay text by 2 seconds, and auto-skip pauses at 2x.',
    'homePage.promo.ch3.title': 'Swipe SRS Flashcards',
    'homePage.promo.ch3.desc':
      'Review saved expressions with scene context using spaced repetition.',
    'homePage.promo.ch4.title': 'Teacher Workspace',
    'homePage.promo.ch4.desc':
      'Run student groups, annotate on a live board, and generate lessons from scenes.',
    'homePage.mobileCta.beta': 'Start free in open beta',
    'homePage.mobileCta.limits': 'Try free with 100 translations',
    'homePage.pricing.sectionTitle': 'Plans',
    'homePage.faq.sectionTitle': 'Questions and answers',
    'homePage.faq.q1': 'What content can I learn with in SubStreamEdu?',
    'homePage.faq.q1.item1Title': 'YouTube:',
    'homePage.faq.q1.item1Desc': 'paste any video, podcast, interview, or lecture link.',
    'homePage.faq.q1.item2Title': 'Movies & Series:',
    'homePage.faq.q1.item2Desc': 'your own files (.mp4, .mkv, .srt) or via our Telegram bot',
    'homePage.faq.q1.item3Title': 'Music & Songs:',
    'homePage.faq.q1.item3Desc':
      'learn English with synchronized lyrics. Highlight words and phrases to translate.',
    'homePage.faq.q1.item4Title': 'Custom & AI Texts:',
    'homePage.faq.q1.item4Desc':
      'paste any text or generate interactive stories tailored to your CEFR level (A1–C1) and topic.',
    'homePage.faq.q1.item5Title': 'Subtitles & Books as Text:',
    'homePage.faq.q1.item5Desc':
      'read movie transcripts or graded EPUB/TXT books and highlight words like copying text.',
    'homePage.faq.q2': 'How to upload a video?',
    'homePage.faq.q2.step1':
      'Upload any video file (.mp4 or .mkv) with the movie title in the filename, or paste a YouTube link.',
    'homePage.faq.q2.step2':
      'Choose matching subtitles from the suggested list, or upload your own .srt file.',
    'homePage.faq.q2.step3':
      'Watch and highlight unfamiliar words or whole phrases with your cursor (just like copying text).',
    'homePage.faq.q2.step4':
      'Save words directly into your smart SRS dictionary with translation, context, and audio.',
    'homePage.faq.q3': 'Is it free?',
    'homePage.faq.a3':
      'Yes. You get 100 translations and 50 saved words for free. Subscriptions unlock unlimited translations and full features.',
    'homePage.faq.q4': 'What is Active Listening Mode and default subtitle blur?',
    'homePage.faq.a4':
      'Subtitles blur by default so you listen to native speech before reading. Hover over the subtitle or tap on mobile to reveal it. You can also turn on a 2-second subtitle delay in the player settings.',
    'homePage.faq.q5': 'What makes the Smart Dictionary special?',
    'homePage.faq.a5':
      'SubStreamEdu analyzes sentence context to translate idioms and phrasal verbs accurately. Every saved word includes pronunciation audio, phonetics, and the video timestamp, scheduled for review with the FSRS algorithm.',
    'homePage.faq.q6': 'How do reviews work in Telegram?',
    'homePage.faq.a6':
      'Your dictionary connects directly to the Telegram bot. Each morning the bot sends review flashcards, quick quizzes, and progress stats.',
    'homePage.cta.title': 'Learn English from the content you already enjoy.',
    'homePage.cta.button': 'Start free',
  },

  ru: {
    signIn: 'Войти',
    'homePage.seo.title': 'Учите английский по любимым видео и фильмам | SubStreamEdu',
    'homePage.seo.description':
      'Учите английский по фильмам, YouTube, музыке и книгам. Размытие субтитров, задержка на 2 секунды и мгновенный перевод фраз в контексте.',
    'homePage.hero.title': 'Учите английский по любимым видео и фильмам.',
    'homePage.hero.subtitle':
      'Сначала слушайте живую речь, потом читайте. Размытие субтитров, задержка текста на 2 секунды и мгновенный перевод любой фразы в контексте.',
    'homePage.hero.ctaPrimary': 'Попробовать на YouTube',
    'homePage.hero.metaBeta':
      'Бесплатно на время открытой беты — без ограничений на переводы и словарь.',
    'homePage.hero.metaLimits': '100 бесплатных контекстных переводов после регистрации.',
    'homePage.promo.ch1.title': 'Мгновенный перевод фраз',
    'homePage.promo.ch1.desc':
      'Выделяйте любую фразу в субтитрах фильма или видео на YouTube и добавляйте в словарь в один клик.',
    'homePage.promo.ch2.title': 'Умная тренировка слуха',
    'homePage.promo.ch2.desc':
      'Размытие субтитров (открываются при наведении), задержка текста на 2 секунды и ускорение пауз в 2 раза.',
    'homePage.promo.ch3.title': 'Умные карточки со свайпом',
    'homePage.promo.ch3.desc':
      'Повторяйте сохранённые выражения в контексте сцены по алгоритму интервального повторения.',
    'homePage.promo.ch4.title': 'Пространство для преподавателей',
    'homePage.promo.ch4.desc':
      'Ведите группы учеников, разбирайте фразы на интерактивной доске и создавайте уроки из сцен.',
    'homePage.mobileCta.beta': 'Начать бесплатно в бете',
    'homePage.mobileCta.limits': 'Попробовать бесплатно (100 переводов)',
    'homePage.pricing.sectionTitle': 'Тарифы',
    'homePage.pricing.free.title': 'Бесплатный',
    'homePage.pricing.free.feature1': 'До 100 переводов',
    'homePage.pricing.free.feature2': 'До 50 слов в словаре',
    'homePage.pricing.free.feature3': 'Контекстный AI-перевод',
    'homePage.pricing.free.cta': 'Начать бесплатно',
    'homePage.pricing.premium.title': 'Премиум',
    'homePage.pricing.premium.feature1': 'Безлимитные переводы',
    'homePage.pricing.premium.feature2': 'Безлимитный словарь',
    'homePage.pricing.premium.feature3': 'Контекстный AI-перевод',
    'homePage.pricing.premium.feature3a': 'Фильмы, субтитры, YouTube, песни и книги',
    'homePage.pricing.premium.cta': 'Оформить подписку',
    'homePage.pricing.lifetime.title': 'Навсегда',
    'homePage.pricing.lifetime.feature1': 'Все функции Премиум навсегда',
    'homePage.pricing.lifetime.feature2': 'Разовый платёж',
    'homePage.pricing.lifetime.feature3': 'Приоритетная VIP-поддержка',
    'homePage.pricing.lifetime.cta': 'Получить вечный доступ',
    'homePage.faq.sectionTitle': 'Вопросы и ответы',
    'homePage.faq.q1': 'По каким материалам можно учиться в SubStreamEdu?',
    'homePage.faq.q1.item1Title': 'YouTube:',
    'homePage.faq.q1.item1Desc': 'вставьте ссылку на любое видео, подкаст, интервью или лекцию.',
    'homePage.faq.q1.item2Title': 'Фильмы и сериалы:',
    'homePage.faq.q1.item2Desc': 'ваши файлы (.mp4, .mkv, .srt) или через нашего Telegram-бота',
    'homePage.faq.q1.item3Title': 'Музыка и песни:',
    'homePage.faq.q1.item3Desc':
      'учите английский с синхронизированными текстами песен. Выделяйте слова и фразы для перевода.',
    'homePage.faq.q1.item4Title': 'Свои и AI-тексты:',
    'homePage.faq.q1.item4Desc':
      'вставьте любой текст или сгенерируйте интерактивные истории под ваш уровень CEFR (A1–C1) и тему.',
    'homePage.faq.q1.item5Title': 'Субтитры и книги как текст:',
    'homePage.faq.q1.item5Desc':
      'читайте транскрипты фильмов или адаптированные книги EPUB/TXT и выделяйте фразы как обычный текст.',
    'homePage.faq.q2': 'Как загрузить видео?',
    'homePage.faq.q2.step1':
      'Загрузите любой видеофайл (.mp4 или .mkv) с названием фильма в имени файла или вставьте ссылку на YouTube.',
    'homePage.faq.q2.step2':
      'Выберите подходящие субтитры из предложенного списка или загрузите свой файл .srt.',
    'homePage.faq.q2.step3':
      'Смотрите видео и выделяйте незнакомые слова или целые фразы курсором (как при копировании текста).',
    'homePage.faq.q2.step4':
      'Добавляйте слова в умный SRS-словарь вместе с переводом, контекстом и озвучкой.',
    'homePage.faq.q3': 'Это бесплатно?',
    'homePage.faq.a3':
      'Да. Доступно до 100 переводов и 50 сохранённых слов бесплатно. Подписка снимает все ограничения.',
    'homePage.faq.q4': 'Что такое режим активного слушания и размытие субтитров?',
    'homePage.faq.a4':
      'Субтитры размыты по умолчанию, чтобы вы сначала слушали живую речь. Наведите курсор или коснитесь экрана на телефоне, чтобы увидеть текст. В настройках плеера также можно включить задержку субтитров на 2 секунды.',
    'homePage.faq.q5': 'Чем особенный умный словарь?',
    'homePage.faq.a5':
      'SubStreamEdu анализирует контекст предложения, чтобы точно переводить идиомы и фразовые глаголы. Каждое сохранённое слово включает озвучку, транскрипцию и таймкод сцены, а повторения планируются по алгоритму FSRS.',
    'homePage.faq.q6': 'Как работают повторения в Telegram?',
    'homePage.faq.a6':
      'Ваш словарь подключён напрямую к Telegram-боту. Каждое утро бот присылает карточки для повторения, быстрые квизы и статистику прогресса.',
    'homePage.cta.title': 'Учите английский по тому, что сами любите смотреть.',
    'homePage.cta.button': 'Начать бесплатно',
  },

  uk: {
    signIn: 'Увійти',
    'homePage.seo.title': 'Вивчай англійську на улюблених відео та фільмах | SubStreamEdu',
    'homePage.seo.description':
      'Вивчай англійську з фільмів, YouTube, музики та книг. Розмиття субтитрів, затримка на 2 секунди та миттєвий переклад фраз у контексті.',
    'homePage.hero.title': 'Вивчай англійську на улюблених відео та фільмах.',
    'homePage.hero.subtitle':
      'Спершу слухай живу мову, потім читай. Розмиття субтитрів, затримка тексту на 2 секунди та миттєвий переклад будь-якої фрази в контексті.',
    'homePage.hero.ctaPrimary': 'Спробувати на YouTube',
    'homePage.hero.metaBeta':
      'Безкоштовно на час відкритої бети — безлімітний переклад і додавання слів у словник.',
    'homePage.hero.metaLimits': '100 безкоштовних контекстних перекладів після реєстрації.',
    'homePage.promo.ch1.title': 'Миттєвий переклад фраз',
    'homePage.promo.ch1.desc':
      'Виділяй будь-яку фразу в субтитрах фільму чи відео на YouTube і додавай у словник в один клік.',
    'homePage.promo.ch2.title': 'Розумне тренування слуху',
    'homePage.promo.ch2.desc':
      'Розмиття субтитрів (відкриваються при наведенні), затримка тексту на 2 секунди та прискорення пауз у 2 рази.',
    'homePage.promo.ch3.title': 'Розумні картки зі свайпом',
    'homePage.promo.ch3.desc':
      'Повторюй збережені вирази у контексті сцени за алгоритмом інтервального повторення.',
    'homePage.promo.ch4.title': 'Простір для викладачів',
    'homePage.promo.ch4.desc':
      'Веди групи учнів, розбирай фрази на інтерактивній дошці та генеруй уроки зі сцен.',
    'homePage.mobileCta.beta': 'Почати безкоштовно в беті',
    'homePage.mobileCta.limits': 'Спробувати безкоштовно (100 перекладів)',
    'homePage.pricing.sectionTitle': 'Тарифи',
    'homePage.pricing.free.title': 'Безкоштовний',
    'homePage.pricing.free.feature1': 'До 100 перекладів',
    'homePage.pricing.free.feature2': 'До 50 слів у словнику',
    'homePage.pricing.free.feature3': 'Контекстний AI-переклад',
    'homePage.pricing.free.cta': 'Почати безкоштовно',
    'homePage.pricing.premium.title': 'Преміум',
    'homePage.pricing.premium.feature1': 'Безлімітні переклади',
    'homePage.pricing.premium.feature2': 'Безлімітний словник',
    'homePage.pricing.premium.feature3': 'Контекстний AI-переклад',
    'homePage.pricing.premium.feature3a': 'Фільми, субтитри, YouTube, пісні та книги',
    'homePage.pricing.premium.cta': 'Оформити підписку',
    'homePage.pricing.lifetime.title': 'Назавжди',
    'homePage.pricing.lifetime.feature1': 'Усі функції Преміум назавжди',
    'homePage.pricing.lifetime.feature2': 'Разовий платіж',
    'homePage.pricing.lifetime.feature3': 'Пріоритетна VIP-підтримка',
    'homePage.pricing.lifetime.cta': 'Отримати вічний доступ',
    'homePage.faq.sectionTitle': 'Питання та відповіді',
    'homePage.faq.q1': 'За якими матеріалами можна вчитися в SubStreamEdu?',
    'homePage.faq.q1.item1Title': 'YouTube:',
    'homePage.faq.q1.item1Desc': 'встав посилання на будь-яке відео, подкаст, інтерв’ю чи лекцію.',
    'homePage.faq.q1.item2Title': 'Фільми та серіали:',
    'homePage.faq.q1.item2Desc': 'власні файли (.mp4, .mkv, .srt) або через нашого Telegram-бота',
    'homePage.faq.q1.item3Title': 'Музика та пісні:',
    'homePage.faq.q1.item3Desc':
      'вивчай англійську із синхронізованими текстами пісень. Виділяй слова та фрази для перекладу.',
    'homePage.faq.q1.item4Title': 'Власні та AI-тексти:',
    'homePage.faq.q1.item4Desc':
      'встав будь-який текст або згенеруй інтерактивні історії під твій рівень CEFR (A1–C1) та тему.',
    'homePage.faq.q1.item5Title': 'Субтитри та книги як текст:',
    'homePage.faq.q1.item5Desc':
      'читай транскрипти фільмів або адаптовані книги EPUB/TXT і виділяй фрази як звичайний текст.',
    'homePage.faq.q2': 'Як завантажити відео?',
    'homePage.faq.q2.step1':
      'Завантаж будь-який відеофайл (.mp4 або .mkv) з назвою фільму в імені файлу або встав посилання на YouTube.',
    'homePage.faq.q2.step2':
      'Обери відповідні субтитри із запропонованого списку або завантаж власний файл .srt.',
    'homePage.faq.q2.step3':
      'Дивись відео й виділяй незнайомі слова або цілі фрази курсором (як під час копіювання тексту).',
    'homePage.faq.q2.step4':
      'Додавай слова в розумний SRS-словник разом із перекладом, контекстом і вимовою.',
    'homePage.faq.q3': 'Це безкоштовно?',
    'homePage.faq.a3':
      'Так. Доступно до 100 перекладів і 50 збережених слів безкоштовно. Підписка відкриває безлімітний доступ.',
    'homePage.faq.q4': 'Що таке режим активного слухання та розмиття субтитрів?',
    'homePage.faq.a4':
      'Субтитри розмиті за замовчуванням, щоб ти спершу слухав живу мову. Наведи курсор або торкнися екрана на телефоні, щоб побачити текст. У налаштуваннях плеєра також можна увімкнути затримку субтитрів на 2 секунди.',
    'homePage.faq.q5': 'Чим особливий розумний словник?',
    'homePage.faq.a5':
      'SubStreamEdu аналізує контекст речення, щоб точно перекладати ідіоми та фразові дієслова. Кожне збережене слово містить озвучку, транскрипцію й таймкод сцени, а повторення плануються за алгоритмом FSRS.',
    'homePage.faq.q6': 'Як працюють повторення в Telegram?',
    'homePage.faq.a6':
      'Твій словник підключений напряму до Telegram-бота. Щоранку бот надсилає картки для повторення, швидкі квізи та статистику прогресу.',
    'homePage.cta.title': 'Вивчай англійську на відео та фільмах, які тобі подобаються.',
    'homePage.cta.button': 'Почати безкоштовно',
  },

  pl: {
    signIn: 'Zaloguj się',
    'homePage.seo.title': 'Ucz się angielskiego z treści, które lubisz | SubStreamEdu',
    'homePage.seo.description':
      'Ucz się angielskiego z filmów, YouTube, muzyki i książek. Rozmywanie napisów, opóźnienie o 2 sekundy i kontekstowe tłumaczenie fraz.',
    'homePage.hero.title': 'Ucz się angielskiego z treści, które lubisz.',
    'homePage.hero.subtitle':
      'Najpierw słuchaj żywej mowy, potem czytaj. Rozmywaj napisy, opóźniaj tekst o 2 sekundy i zaznaczaj dowolną frazę, aby przetłumaczyć ją w kontekście.',
    'homePage.hero.ctaPrimary': 'Wypróbuj z filmem na YouTube',
    'homePage.hero.metaBeta':
      'Za darmo w otwartej becie — nielimitowane tłumaczenia i zapisy w słowniku.',
    'homePage.hero.metaLimits': 'Zawiera 100 darmowych tłumaczeń kontekstowych po rejestracji.',
    'homePage.promo.ch1.title': 'Natychmiastowe tłumaczenie fraz',
    'homePage.promo.ch1.desc':
      'Zaznacz dowolną frazę w napisach filmu lub YouTube i zapisz ją jednym kliknięciem.',
    'homePage.promo.ch2.title': 'Inteligentny trening słuchu',
    'homePage.promo.ch2.desc':
      'Rozmycie napisów do najechania, opóźnienie tekstu o 2 s i przyspieszanie pauz 2×.',
    'homePage.promo.ch3.title': 'Fiszki SRS gestem',
    'homePage.promo.ch3.desc':
      'Powtarzaj zapisane wyrażenia z kontekstem sceny dzięki powtórkom interwałowym.',
    'homePage.promo.ch4.title': 'Przestrzeń dla nauczycieli',
    'homePage.promo.ch4.desc':
      'Prowadź grupy uczniów, pracuj na tablicy na żywo i generuj lekcje ze scen.',
    'homePage.mobileCta.beta': 'Zacznij za darmo w becie',
    'homePage.mobileCta.limits': 'Wypróbuj za darmo (100 tłumaczeń)',
    'homePage.pricing.sectionTitle': 'Plany',
    'homePage.faq.sectionTitle': 'Pytania i odpowiedzi',
    'homePage.faq.q1': 'Z jakich treści mogę się uczyć w SubStreamEdu?',
    'homePage.faq.q1.item1Title': 'YouTube:',
    'homePage.faq.q1.item1Desc': 'wklej link do dowolnego filmu, podcastu, wywiadu lub wykładu.',
    'homePage.faq.q1.item2Title': 'Filmy i seriale:',
    'homePage.faq.q1.item2Desc': 'własne pliki (.mp4, .mkv, .srt) lub przez naszego bota Telegram',
    'homePage.faq.q1.item3Title': 'Muzyka i piosenki:',
    'homePage.faq.q1.item3Desc':
      'ucz się angielskiego z zsynchronizowanymi tekstami. Zaznaczaj słowa i frazy.',
    'homePage.faq.q1.item4Title': 'Własne teksty i AI:',
    'homePage.faq.q1.item4Desc':
      'wklej dowolny tekst lub wygeneruj historie dopasowane do poziomu CEFR (A1–C1).',
    'homePage.faq.q1.item5Title': 'Napisy i książki jako tekst:',
    'homePage.faq.q1.item5Desc':
      'czytaj transkrypcje filmów lub książki EPUB/TXT i zaznaczaj frazy jak zwykły tekst.',
    'homePage.faq.q2': 'Jak przesłać wideo?',
    'homePage.faq.q2.step1':
      'Prześlij plik wideo (.mp4 lub .mkv) z tytułem w nazwie lub wklej link do YouTube.',
    'homePage.faq.q2.step2': 'Wybierz dopasowane napisy z listy albo prześlij własny plik .srt.',
    'homePage.faq.q2.step3':
      'Oglądaj i zaznaczaj nieznane słowa lub całe frazy kursorem.',
    'homePage.faq.q2.step4':
      'Zapisuj słówka do słownika SRS z tłumaczeniem, kontekstem i wymową.',
    'homePage.faq.q3': 'Czy to jest darmowe?',
    'homePage.faq.a3':
      'Tak. Otrzymujesz 100 tłumaczeń i 50 zapisanych słów za darmo. Subskrypcja odblokowuje pełny dostęp.',
    'homePage.faq.q4': 'Czym jest tryb aktywnego słuchania i rozmycie napisów?',
    'homePage.faq.a4':
      'Napisy są domyślnie rozmyte, abyś najpierw słuchał mowy. Najedź kursorem lub dotknij ekranu, aby je odkryć. Możesz też włączyć 2-sekundowe opóźnienie.',
    'homePage.faq.q5': 'Co wyróżnia inteligentny słownik?',
    'homePage.faq.a5':
      'SubStreamEdu analizuje kontekst zdania, aby trafnie tłumaczyć idiomy i czasowniki frazowe. Każde słowo ma audio, fonetykę i znacznik czasu ze sceny.',
    'homePage.faq.q6': 'Jak działają powtórki w Telegramie?',
    'homePage.faq.a6':
      'Twój słownik łączy się z botem Telegram. Każdego ranka bot wysyła fiszki, krótkie quizy i statystyki postępów.',
    'homePage.cta.title': 'Ucz się angielskiego z treści, które już lubisz.',
    'homePage.cta.button': 'Zacznij za darmo',
  },

  es: {
    signIn: 'Iniciar sesión',
    'homePage.seo.title': 'Aprende inglés con el contenido que amas | SubStreamEdu',
    'homePage.seo.description':
      'Aprende inglés con películas, YouTube, música y libros. Subtítulos difuminados, retraso de 2 segundos y traducción contextual.',
    'homePage.hero.title': 'Aprende inglés con el contenido que amas.',
    'homePage.hero.subtitle':
      'Escucha el habla nativa antes de leer. Difumina subtítulos, retrasa el texto 2 segundos y resalta cualquier frase para traducirla en contexto.',
    'homePage.hero.ctaPrimary': 'Probar con un video de YouTube',
    'homePage.hero.metaBeta':
      'Gratis durante la beta abierta — traducciones y guardados ilimitados.',
    'homePage.hero.metaLimits': 'Incluye 100 traducciones contextuales gratis al registrarte.',
    'homePage.promo.ch1.title': 'Traducción instantánea de frases',
    'homePage.promo.ch1.desc':
      'Resalta cualquier frase en subtítulos de películas o YouTube y guárdala en un clic.',
    'homePage.promo.ch2.title': 'Escucha inteligente',
    'homePage.promo.ch2.desc':
      'Difumina subtítulos hasta pasar el cursor, retrasa el texto 2 s y acelera pausas a 2×.',
    'homePage.promo.ch3.title': 'Tarjetas SRS con swipe',
    'homePage.promo.ch3.desc':
      'Repasa expresiones guardadas con contexto de la escena usando repetición espaciada.',
    'homePage.promo.ch4.title': 'Espacio para profesores',
    'homePage.promo.ch4.desc':
      'Gestiona grupos, anota en una pizarra en vivo y genera lecciones a partir de escenas.',
    'homePage.mobileCta.beta': 'Empieza gratis en la beta',
    'homePage.mobileCta.limits': 'Prueba gratis con 100 traducciones',
    'homePage.pricing.sectionTitle': 'Planes',
    'homePage.faq.sectionTitle': 'Preguntas y respuestas',
    'homePage.faq.q1': '¿Con qué contenido puedo aprender en SubStreamEdu?',
    'homePage.faq.q1.item1Title': 'YouTube:',
    'homePage.faq.q1.item1Desc': 'pega cualquier enlace de video, podcast, entrevista o clase.',
    'homePage.faq.q1.item2Title': 'Películas y series:',
    'homePage.faq.q1.item2Desc': 'tus propios archivos (.mp4, .mkv, .srt) o mediante nuestro bot de Telegram',
    'homePage.faq.q1.item3Title': 'Música y canciones:',
    'homePage.faq.q1.item3Desc':
      'aprende inglés con letras sincronizadas. Resalta palabras y frases para traducir.',
    'homePage.faq.q1.item4Title': 'Textos propios y con IA:',
    'homePage.faq.q1.item4Desc':
      'pega cualquier texto o genera historias interactivas para tu nivel CEFR (A1–C1).',
    'homePage.faq.q1.item5Title': 'Subtítulos y libros como texto:',
    'homePage.faq.q1.item5Desc':
      'lee transcripciones o libros EPUB/TXT y resalta frases como al copiar texto.',
    'homePage.faq.q2': '¿Cómo subir un video?',
    'homePage.faq.q2.step1':
      'Sube cualquier archivo de video (.mp4 o .mkv) o pega un enlace de YouTube.',
    'homePage.faq.q2.step2': 'Elige subtítulos sugeridos o sube tu propio archivo .srt.',
    'homePage.faq.q2.step3':
      'Mira y resalta palabras o frases completas con el cursor.',
    'homePage.faq.q2.step4':
      'Guarda palabras en tu diccionario SRS con traducción, contexto y audio.',
    'homePage.faq.q3': '¿Es gratis?',
    'homePage.faq.a3':
      'Sí. Tienes 100 traducciones y 50 palabras guardadas gratis. Las suscripciones desbloquean uso ilimitado.',
    'homePage.faq.q4': '¿Qué es el Modo de Escucha Activa y el desenfoque de subtítulos?',
    'homePage.faq.a4':
      'Los subtítulos aparecen difuminados para que escuches antes de leer. Pasa el cursor o toca en móvil para revelarlos. También puedes activar un retraso de 2 segundos.',
    'homePage.faq.q5': '¿Qué hace especial al Diccionario Inteligente?',
    'homePage.faq.a5':
      'SubStreamEdu analiza el contexto de la frase para traducir modismos y phrasal verbs con precisión. Cada palabra incluye audio, fonética, marca de tiempo y algoritmo FSRS.',
    'homePage.faq.q6': '¿Cómo funcionan los repasos en Telegram?',
    'homePage.faq.a6':
      'Tu diccionario se conecta con el bot de Telegram. Cada mañana envía tarjetas de repaso, cuestionarios rápidos y estadísticas.',
    'homePage.cta.title': 'Aprende inglés con el contenido que ya disfrutas.',
    'homePage.cta.button': 'Empezar gratis',
  },

  de: {
    signIn: 'Anmelden',
    'homePage.seo.title': 'Englisch lernen mit Inhalten, die du liebst | SubStreamEdu',
    'homePage.seo.description':
      'Lerne Englisch mit Filmen, YouTube, Musik und Büchern. Verschwommene Untertitel, 2-Sekunden-Verzögerung und Kontextübersetzung.',
    'homePage.hero.title': 'Lerne Englisch mit Inhalten, die du liebst.',
    'homePage.hero.subtitle':
      'Höre zuerst echte Sprache, lies danach. Verschleiere Untertitel, verzögere Text um 2 Sekunden und markiere jede Phrase für eine Kontextübersetzung.',
    'homePage.hero.ctaPrimary': 'Mit einem YouTube-Video testen',
    'homePage.hero.metaBeta':
      'Kostenlos in der offenen Beta — unbegrenzte Übersetzungen und Wörterbuch-Einträge.',
    'homePage.hero.metaLimits': 'Enthält 100 kostenlose Kontextübersetzungen nach der Anmeldung.',
    'homePage.promo.ch1.title': 'Sofortige Phrasenübersetzung',
    'homePage.promo.ch1.desc':
      'Markiere beliebige Phrasen in Film- oder YouTube-Untertiteln und speichere sie mit einem Klick.',
    'homePage.promo.ch2.title': 'Smartes Hörtraining',
    'homePage.promo.ch2.desc':
      'Untertitel bis zum Hover verwischen, 2 Sekunden verzögern und Pausen mit 2× überspringen.',
    'homePage.promo.ch3.title': 'SRS-Lernkarten per Swipe',
    'homePage.promo.ch3.desc':
      'Wiederhole gespeicherte Ausdrücke mit Szenenkontext per Spaced Repetition.',
    'homePage.promo.ch4.title': 'Bereich für Lehrkräfte',
    'homePage.promo.ch4.desc':
      'Verwalte Gruppen, nutze das Live-Whiteboard und erstelle Lektionen aus Szenen.',
    'homePage.mobileCta.beta': 'Kostenlos in der Beta starten',
    'homePage.mobileCta.limits': 'Kostenlos testen (100 Übersetzungen)',
    'homePage.pricing.sectionTitle': 'Tarife',
    'homePage.faq.sectionTitle': 'Fragen und Antworten',
    'homePage.faq.q1': 'Mit welchen Inhalten kann ich in SubStreamEdu lernen?',
    'homePage.faq.q1.item1Title': 'YouTube:',
    'homePage.faq.q1.item1Desc': 'füge jeden Video-, Podcast-, Interview- oder Vorlesungslink ein.',
    'homePage.faq.q1.item2Title': 'Filme & Serien:',
    'homePage.faq.q1.item2Desc': 'eigene Dateien (.mp4, .mkv, .srt) oder über unseren Telegram-Bot',
    'homePage.faq.q1.item3Title': 'Musik & Songs:',
    'homePage.faq.q1.item3Desc':
      'lerne Englisch mit synchronisierten Songtexten und markiere Phrasen.',
    'homePage.faq.q1.item4Title': 'Eigene & KI-Texte:',
    'homePage.faq.q1.item4Desc':
      'füge eigenen Text ein oder generiere Geschichten für dein CEFR-Niveau (A1–C1).',
    'homePage.faq.q1.item5Title': 'Untertitel & Bücher als Text:',
    'homePage.faq.q1.item5Desc':
      'lies Transkripte oder EPUB/TXT-Bücher und markiere Wörter wie beim Kopieren.',
    'homePage.faq.q2': 'Wie lade ich ein Video hoch?',
    'homePage.faq.q2.step1':
      'Lade eine Videodatei (.mp4 oder .mkv) hoch oder füge einen YouTube-Link ein.',
    'homePage.faq.q2.step2': 'Wähle passende Untertitel aus der Liste oder lade eine eigene .srt-Datei hoch.',
    'homePage.faq.q2.step3': 'Markiere beim Anschauen unbekannte Wörter oder ganze Phrasen.',
    'homePage.faq.q2.step4': 'Speichere sie mit Übersetzung, Kontext und Audio im SRS-Wörterbuch.',
    'homePage.faq.q3': 'Ist es kostenlos?',
    'homePage.faq.a3':
      'Ja. 100 Übersetzungen und 50 gespeicherte Wörter sind kostenlos. Abos schalten unbegrenzte Nutzung frei.',
    'homePage.faq.q4': 'Was ist der Active-Listening-Modus mit verwischten Untertiteln?',
    'homePage.faq.a4':
      'Untertitel sind standardmäßig verschwommen, damit du erst zuhörst. Zum Aufdecken einfach mit der Maus darüberfahren oder tippen.',
    'homePage.faq.q5': 'Was macht das Smart-Wörterbuch besonders?',
    'homePage.faq.a5':
      'SubStreamEdu analysiert den Satzkontext für präzise Übersetzungen von Redewendungen. Jedes Wort enthält Audio, Lautschrift, Zeitstempel und FSRS-Planung.',
    'homePage.faq.q6': 'Wie funktionieren Wiederholungen in Telegram?',
    'homePage.faq.a6':
      'Dein Wörterbuch verbindet sich direkt mit dem Telegram-Bot, der dir jeden Morgen Lernkarten und kurze Quizze schickt.',
    'homePage.cta.title': 'Lerne Englisch mit Inhalten, die dir schon gefallen.',
    'homePage.cta.button': 'Kostenlos starten',
  },

  pt: {
    signIn: 'Entrar',
    'homePage.seo.title': 'Aprenda inglês com o conteúdo que você ama | SubStreamEdu',
    'homePage.seo.description':
      'Aprenda inglês com filmes, YouTube, música e livros. Legendas borradas, atraso de 2 segundos e tradução contextual.',
    'homePage.hero.title': 'Aprenda inglês com o conteúdo que você ama.',
    'homePage.hero.subtitle':
      'Ouça a fala nativa antes de ler. Borre legendas, atrase o texto em 2 segundos e destaque qualquer frase para traduzir no contexto.',
    'homePage.hero.ctaPrimary': 'Testar com um vídeo do YouTube',
    'homePage.hero.metaBeta':
      'Grátis durante a beta aberta — traduções e salvamentos ilimitados.',
    'homePage.hero.metaLimits': 'Inclui 100 traduções contextuais grátis ao criar conta.',
    'homePage.promo.ch1.title': 'Tradução instantânea de frases',
    'homePage.promo.ch1.desc':
      'Destaque qualquer frase em legendas de filmes ou YouTube e salve com um clique.',
    'homePage.promo.ch2.title': 'Escuta inteligente',
    'homePage.promo.ch2.desc':
      'Borre legendas até passar o cursor, atrase o texto em 2 s e acelere pausas em 2×.',
    'homePage.promo.ch3.title': 'Flashcards SRS com swipe',
    'homePage.promo.ch3.desc':
      'Revise expressões salvas com contexto da cena usando repetição espaçada.',
    'homePage.promo.ch4.title': 'Espaço para professores',
    'homePage.promo.ch4.desc':
      'Gerencie turmas, anote no quadro ao vivo e gere aulas a partir de cenas.',
    'homePage.mobileCta.beta': 'Começar grátis na beta',
    'homePage.mobileCta.limits': 'Testar grátis com 100 traduções',
    'homePage.pricing.sectionTitle': 'Planos',
    'homePage.faq.sectionTitle': 'Perguntas e respostas',
    'homePage.faq.q1': 'Com quais conteúdos posso aprender no SubStreamEdu?',
    'homePage.faq.q1.item1Title': 'YouTube:',
    'homePage.faq.q1.item1Desc': 'cole qualquer link de vídeo, podcast, entrevista ou aula.',
    'homePage.faq.q1.item2Title': 'Filmes e séries:',
    'homePage.faq.q1.item2Desc': 'seus próprios arquivos (.mp4, .mkv, .srt) ou via nosso bot no Telegram',
    'homePage.faq.q1.item3Title': 'Música e letras:',
    'homePage.faq.q1.item3Desc': 'aprenda inglês com letras sincronizadas destacando palavras e frases.',
    'homePage.faq.q1.item4Title': 'Textos próprios e IA:',
    'homePage.faq.q1.item4Desc': 'cole qualquer texto ou gere histórias para o seu nível CEFR (A1–C1).',
    'homePage.faq.q1.item5Title': 'Legendas e livros como texto:',
    'homePage.faq.q1.item5Desc': 'leia transcrições ou livros EPUB/TXT destacando frases como ao copiar texto.',
    'homePage.faq.q2': 'Como enviar um vídeo?',
    'homePage.faq.q2.step1': 'Envie um vídeo (.mp4 ou .mkv) ou cole um link do YouTube.',
    'homePage.faq.q2.step2': 'Escolha legendas sugeridas ou envie seu próprio arquivo .srt.',
    'homePage.faq.q2.step3': 'Assista e destaque palavras ou frases inteiras com o cursor.',
    'homePage.faq.q2.step4': 'Salve no dicionário SRS com tradução, contexto e áudio.',
    'homePage.faq.q3': 'É gratuito?',
    'homePage.faq.a3':
      'Sim. Você recebe 100 traduções e 50 palavras salvas grátis. Assinaturas liberam uso ilimitado.',
    'homePage.faq.q4': 'O que é o Modo de Escuta Ativa e o desfoque de legendas?',
    'homePage.faq.a4':
      'As legendas ficam borradas por padrão para você ouvir antes de ler. Passe o cursor ou toque no celular para revelar.',
    'homePage.faq.q5': 'O que torna o Dicionário Inteligente especial?',
    'homePage.faq.a5':
      'O SubStreamEdu analisa o contexto da frase para traduzir expressões com precisão, incluindo áudio, fonética, tempo da cena e FSRS.',
    'homePage.faq.q6': 'Como funcionam as revisões no Telegram?',
    'homePage.faq.a6':
      'Seu dicionário conecta-se ao bot do Telegram, que envia flashcards, quizzes rápidos e progresso toda manhã.',
    'homePage.cta.title': 'Aprenda inglês com o conteúdo que você já curte.',
    'homePage.cta.button': 'Começar grátis',
  },

  tr: {
    signIn: 'Giriş yap',
    'homePage.seo.title': 'Sevdiğin içeriklerle İngilizce öğren | SubStreamEdu',
    'homePage.seo.description':
      'Filmler, YouTube, müzik ve kitaplarla İngilizce öğren. Bulanık altyazılar, 2 saniye gecikme ve bağlamsal çeviri.',
    'homePage.hero.title': 'Sevdiğin içeriklerle İngilizce öğren.',
    'homePage.hero.subtitle':
      'Okumadan önce doğal konuşmayı dinle. Altyazıları bulanıklaştır, metni 2 saniye geciktir ve herhangi bir ifadeyi seçerek bağlamında çevir.',
    'homePage.hero.ctaPrimary': 'Bir YouTube videosuyla dene',
    'homePage.hero.metaBeta':
      'Açık beta boyunca ücretsiz — sınırsız çeviri ve sözlüğe kaydetme.',
    'homePage.hero.metaLimits': 'Kayıt sonrası 100 ücretsiz bağlamsal çeviri içerir.',
    'homePage.promo.ch1.title': 'Anında İfade Çevirisi',
    'homePage.promo.ch1.desc':
      'Film veya YouTube altyazılarında herhangi bir ifadeyi seç ve tek tıkla kaydet.',
    'homePage.promo.ch2.title': 'Akıllı Dinleme Kontrolleri',
    'homePage.promo.ch2.desc':
      'Üzerine gelene kadar altyazıları bulanıklaştır, 2 sn geciktir ve sessiz araları 2× hızlandır.',
    'homePage.promo.ch3.title': 'Kaydırmalı SRS Kartları',
    'homePage.promo.ch3.desc':
      'Kaydedilen ifadeleri sahne bağlamıyla aralıklı tekrar algoritmasıyla çalış.',
    'homePage.promo.ch4.title': 'Öğretmen Alanı',
    'homePage.promo.ch4.desc':
      'Öğrenci gruplarını yönet, canlı tahtada not al ve sahnelerden ders oluştur.',
    'homePage.mobileCta.beta': 'Açık betada ücretsiz başla',
    'homePage.mobileCta.limits': '100 çeviri ile ücretsiz dene',
    'homePage.pricing.sectionTitle': 'Planlar',
    'homePage.faq.sectionTitle': 'Sıkça sorulan sorular',
    'homePage.faq.q1': 'SubStreamEdu’da hangi içeriklerle öğrenebilirim?',
    'homePage.faq.q1.item1Title': 'YouTube:',
    'homePage.faq.q1.item1Desc': 'herhangi bir video, podcast, röportaj veya ders bağlantısı yapıştır.',
    'homePage.faq.q1.item2Title': 'Filmler ve Diziler:',
    'homePage.faq.q1.item2Desc': 'kendi dosyaların (.mp4, .mkv, .srt) veya Telegram botumuz üzerinden',
    'homePage.faq.q1.item3Title': 'Müzik ve Şarkılar:',
    'homePage.faq.q1.item3Desc': 'senkronize şarkı sözleriyle kelimeleri ve ifadeleri seçerek çevir.',
    'homePage.faq.q1.item4Title': 'Kendi ve Yapay Zeka Metinlerin:',
    'homePage.faq.q1.item4Desc': 'metin yapıştır veya CEFR seviyene (A1–C1) uygun hikâyeler üret.',
    'homePage.faq.q1.item5Title': 'Metin Olarak Altyazı ve Kitaplar:',
    'homePage.faq.q1.item5Desc': 'transkript veya EPUB/TXT kitapları okuyup metin kopyalar gibi seç.',
    'homePage.faq.q2': 'Video nasıl yüklenir?',
    'homePage.faq.q2.step1': 'Bir video dosyası (.mp4 veya .mkv) yükle ya da YouTube linki yapıştır.',
    'homePage.faq.q2.step2': 'Önerilen altyazılardan seç veya kendi .srt dosyanı yükle.',
    'homePage.faq.q2.step3': 'İzlerken bilmediğin kelimeleri veya tüm ifadeleri imleçle seç.',
    'homePage.faq.q2.step4': 'Çeviri, bağlam ve sesle birlikte SRS sözlüğüne kaydet.',
    'homePage.faq.q3': 'Ücretsiz mi?',
    'homePage.faq.a3':
      'Evet. 100 çeviri ve 50 kelime kaydı ücretsizdir. Abonelikler sınırsız erişim sağlar.',
    'homePage.faq.q4': 'Aktif Dinleme Modu ve varsayılan altyazı bulanıklaştırma nedir?',
    'homePage.faq.a4':
      'Önce dinlemen için altyazılar varsayılan olarak bulanıktır. Görmek için üzerine gel veya dokun. İstersen 2 saniye gecikme açabilirsin.',
    'homePage.faq.q5': 'Akıllı Sözlüğü özel yapan nedir?',
    'homePage.faq.a5':
      'SubStreamEdu deyimleri doğru çevirmek için cümle bağlamını analiz eder. Her kelime ses, fonetik, sahne zamanı ve FSRS planlaması içerir.',
    'homePage.faq.q6': 'Telegram tekrarları nasıl çalışır?',
    'homePage.faq.a6':
      'Sözlüğün doğrudan Telegram botuna bağlanır. Bot her sabah tekrar kartları, hızlı testler ve ilerleme istatistikleri gönderir.',
    'homePage.cta.title': 'Zaten sevdiğin içeriklerle İngilizce öğren.',
    'homePage.cta.button': 'Ücretsiz başla',
  },
};

export function getLocaleMessages(locale: HomeLocale): Record<string, string> {
  if (locale === 'en') {
    return { ...enMessages, ...HOME_TRANSLATIONS.en };
  }
  return {
    ...enMessages,
    ...HOME_TRANSLATIONS.en,
    ...HOME_TRANSLATIONS[locale],
  };
}

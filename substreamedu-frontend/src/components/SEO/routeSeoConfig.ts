export interface RouteSeoMeta {
  title: string;
  description: string;
  canonicalPath?: string;
  robots: 'index, follow' | 'noindex, nofollow';
  breadcrumbLabel?: string;
}

const SITE_ORIGIN = 'https://substreamedu.com';

const PUBLIC_ROUTES: Record<string, RouteSeoMeta> = {
  '/videos': {
    title: 'Learn English with Movies & YouTube Subtitles',
    description:
      'Watch YouTube videos or local movie files with blurred subtitles, 2-second listening delay, and instant contextual phrase translation.',
    canonicalPath: '/videos',
    robots: 'index, follow',
    breadcrumbLabel: 'Movies & YouTube',
  },
  '/songs': {
    title: 'Learn English with Songs & Synchronized Lyrics',
    description:
      'Follow real-time synchronized English song lyrics, highlight idioms and phrases in context, and save them to your FSRS dictionary.',
    canonicalPath: '/songs',
    robots: 'index, follow',
    breadcrumbLabel: 'Songs & Lyrics',
  },
  '/subtitles': {
    title: 'Interactive Movie Subtitles & Transcripts',
    description:
      'Read full movie and series subtitle transcripts as interactive text. Highlight phrasal verbs and idioms to translate in context.',
    canonicalPath: '/subtitles',
    robots: 'index, follow',
    breadcrumbLabel: 'Subtitles',
  },
  '/books': {
    title: 'Graded English Books & Interactive EPUB Reader',
    description:
      'Read graded English books or upload your own EPUB and TXT files with instant contextual translation and FSRS vocabulary saving.',
    canonicalPath: '/books',
    robots: 'index, follow',
    breadcrumbLabel: 'Books',
  },
  '/text-paste': {
    title: 'Custom English Texts & AI CEFR Stories',
    description:
      'Paste any English article or generate AI reading passages calibrated to CEFR levels A1 through C1 with instant phrase lookup.',
    canonicalPath: '/text-paste',
    robots: 'index, follow',
    breadcrumbLabel: 'Custom & AI Texts',
  },
  '/dictionary': {
    title: 'Smart Contextual English Dictionary & Vocabulary Builder',
    description:
      'Review saved English words and phrases with native pronunciation audio, phonetics, and original scene context powered by FSRS.',
    canonicalPath: '/dictionary',
    robots: 'index, follow',
    breadcrumbLabel: 'Smart Dictionary',
  },
  '/subscribe': {
    title: 'Pricing & Plans',
    description:
      'Start learning English for free with 100 contextual translations and 50 saved words, or upgrade to Premium for unlimited access.',
    canonicalPath: '/subscribe',
    robots: 'index, follow',
    breadcrumbLabel: 'Pricing',
  },
  '/youtube-demo': {
    title: 'YouTube Active Listening Demo',
    description:
      'Try SubStreamEdu active listening mode on YouTube right away — blur subtitles, highlight idioms, and translate phrases without signing up.',
    canonicalPath: '/youtube-demo',
    robots: 'index, follow',
    breadcrumbLabel: 'YouTube Demo',
  },
  '/movies': {
    title: 'Learn English with Movies — Interactive Demo',
    description:
      'Experience active listening and contextual subtitle translation on movie scenes with no signup required.',
    canonicalPath: '/movies',
    robots: 'index, follow',
    breadcrumbLabel: 'Movies Demo',
  },
  '/demo': {
    title: 'Interactive Video Player Demo',
    description:
      'Try active listening mode, subtitle blur, and contextual translation in the SubStreamEdu video player.',
    canonicalPath: '/youtube-demo',
    robots: 'index, follow',
    breadcrumbLabel: 'Video Demo',
  },
  '/songs-demo': {
    title: 'Synchronized Song Lyrics Demo',
    description:
      'Try learning English from synchronized song lyrics with instant contextual translation.',
    canonicalPath: '/songs-demo',
    robots: 'index, follow',
    breadcrumbLabel: 'Songs Demo',
  },
  '/texts-demo': {
    title: 'Interactive Texts & AI Stories Demo',
    description:
      'Highlight phrases and idioms in interactive English texts and AI-generated CEFR stories.',
    canonicalPath: '/texts-demo',
    robots: 'index, follow',
    breadcrumbLabel: 'Texts Demo',
  },
  '/subtitles-demo': {
    title: 'Interactive Movie Transcripts Demo',
    description:
      'Read movie transcripts as interactive English text and save phrases with context.',
    canonicalPath: '/subtitles-demo',
    robots: 'index, follow',
    breadcrumbLabel: 'Subtitles Demo',
  },
  '/dictionary-demo': {
    title: 'Smart FSRS Dictionary Demo',
    description:
      'Preview how SubStreamEdu stores saved English idioms with phonetics, audio, and scene timestamps.',
    canonicalPath: '/dictionary-demo',
    robots: 'index, follow',
    breadcrumbLabel: 'Dictionary Demo',
  },
  '/review-demo': {
    title: 'FSRS Spaced Repetition Flashcards Demo',
    description:
      'Try FSRS spaced-repetition English flashcards built from real movie and song context.',
    canonicalPath: '/review-demo',
    robots: 'index, follow',
    breadcrumbLabel: 'Review Demo',
  },
};

const PRIVATE_PREFIXES = [
  '/dashboard',
  '/login',
  '/admin',
  '/profile',
  '/groups',
  '/teacher',
  '/lessons',
  '/lesson/',
  '/telegramBot',
  '/tt',
  '/learning',
  '/ui-kit',
  '/subtitles/',
  '/dictionary/resources/',
  '/books/',
];

export function resolveRouteSeo(pathname: string): RouteSeoMeta | null {
  if (pathname === '/') {
    return null; // Handled directly by HomePage (with full Organization/WebSite/SoftwareApplication/FAQ schema)
  }

  const normalized = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  if (PUBLIC_ROUTES[normalized]) {
    return PUBLIC_ROUTES[normalized];
  }

  if (PRIVATE_PREFIXES.some((prefix) => normalized === prefix || normalized.startsWith(prefix))) {
    return {
      title: 'Workspace',
      description: 'SubStreamEdu English learning workspace.',
      robots: 'noindex, nofollow',
    };
  }

  return {
    title: 'Page Not Found',
    description: 'The requested page could not be found on SubStreamEdu.',
    robots: 'noindex, nofollow',
  };
}

export function buildBreadcrumbJsonLd(meta: RouteSeoMeta): Record<string, unknown> | undefined {
  if (!meta.canonicalPath || !meta.breadcrumbLabel) {
    return undefined;
  }

  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      {
        '@type': 'ListItem',
        position: 1,
        name: 'Home',
        item: `${SITE_ORIGIN}/`,
      },
      {
        '@type': 'ListItem',
        position: 2,
        name: meta.breadcrumbLabel,
        item: `${SITE_ORIGIN}${meta.canonicalPath}`,
      },
    ],
  };
}

export function buildCanonicalUrl(canonicalPath?: string): string | undefined {
  return canonicalPath ? `${SITE_ORIGIN}${canonicalPath}` : undefined;
}

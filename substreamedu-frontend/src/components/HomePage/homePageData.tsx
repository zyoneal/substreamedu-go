import React from 'react';
import { IntlShape } from 'react-intl';
import { isPricingEnabled, isUsageLimitsEnabled } from '../../constants/featureFlags';
import styles from './HomePage.module.css';

export interface FaqItem {
  q: string;
  a: React.ReactNode;
}

const FREE_WITH_PLANS = 'Yes. You get 100 translations and 50 saved words for free. Subscriptions unlock unlimited translations and full features.';
const FREE_WITH_LIMITS = 'Includes 100 free contextual translations on signup.';
const FREE_BETA = 'Yes. Translations and dictionary saves are free and unlimited during the open beta. You can try the demo without an account and sign in when you want to save words.';

/** Keeps the answer on the page and in the search markup in step with the enabled plan. */
function freeAnswer(intl?: IntlShape): string {
  if (isPricingEnabled()) {
    return intl ? intl.formatMessage({ id: 'homePage.faq.a3', defaultMessage: FREE_WITH_PLANS }) : FREE_WITH_PLANS;
  }
  if (isUsageLimitsEnabled()) {
    return intl ? intl.formatMessage({ id: 'homePage.hero.metaLimits', defaultMessage: FREE_WITH_LIMITS }) : FREE_WITH_LIMITS;
  }
  return intl ? intl.formatMessage({ id: 'homePage.faq.a3Beta', defaultMessage: FREE_BETA }) : FREE_BETA;
}

export function buildFaqItems(intl: IntlShape): FaqItem[] {
  return [
    {
      q: intl.formatMessage({ id: 'homePage.faq.q3', defaultMessage: 'Is it free?' }),
      a: freeAnswer(intl),
    },
    {
      q: intl.formatMessage({
        id: 'homePage.faq.q1',
        defaultMessage: 'What content can I learn with in SubStreamEdu?',
      }),
      a: (
        <ul className={styles.faqListWrapper}>
          <li className={styles.faqListItem}>
            <span className={styles.faqBulletNumber}>1</span>
            <div>
              <span className={styles.faqItemTitle}>
                {intl.formatMessage({ id: 'homePage.faq.q1.item1Title', defaultMessage: 'YouTube:' })}
              </span>{' '}
              {intl.formatMessage({
                id: 'homePage.faq.q1.item1Desc',
                defaultMessage: 'paste any video, podcast, interview, or lecture link.',
              })}
            </div>
          </li>
          <li className={styles.faqListItem}>
            <span className={styles.faqBulletNumber}>2</span>
            <div>
              <span className={styles.faqItemTitle}>
                {intl.formatMessage({
                  id: 'homePage.faq.q1.item2Title',
                  defaultMessage: 'Movies & Series:',
                })}
              </span>{' '}
              {intl.formatMessage({
                id: 'homePage.faq.q1.item2Desc',
                defaultMessage: 'your own files (.mp4, .mkv, .srt) or via our Telegram bot',
              })}{' '}
              <a href="https://t.me/cinemagic_hd_bot" target="_blank" rel="noopener noreferrer">
                @cinemagic_hd_bot
              </a>
              .
            </div>
          </li>
          <li className={styles.faqListItem}>
            <span className={styles.faqBulletNumber}>3</span>
            <div>
              <span className={styles.faqItemTitle}>
                {intl.formatMessage({
                  id: 'homePage.faq.q1.item3Title',
                  defaultMessage: 'Music & Songs:',
                })}
              </span>{' '}
              {intl.formatMessage({
                id: 'homePage.faq.q1.item3Desc',
                defaultMessage:
                  'learn English with synchronized lyrics. Highlight words and phrases to translate.',
              })}
            </div>
          </li>
          <li className={styles.faqListItem}>
            <span className={styles.faqBulletNumber}>4</span>
            <div>
              <span className={styles.faqItemTitle}>
                {intl.formatMessage({
                  id: 'homePage.faq.q1.item4Title',
                  defaultMessage: 'Custom & AI Texts:',
                })}
              </span>{' '}
              {intl.formatMessage({
                id: 'homePage.faq.q1.item4Desc',
                defaultMessage:
                  'paste any text or generate interactive stories tailored to your CEFR level (A1–C1) and topic.',
              })}
            </div>
          </li>
          <li className={styles.faqListItem}>
            <span className={styles.faqBulletNumber}>5</span>
            <div>
              <span className={styles.faqItemTitle}>
                {intl.formatMessage({
                  id: 'homePage.faq.q1.item5Title',
                  defaultMessage: 'Subtitles & Books as Text:',
                })}
              </span>{' '}
              {intl.formatMessage({
                id: 'homePage.faq.q1.item5Desc',
                defaultMessage:
                  'read movie transcripts or graded EPUB/TXT books and highlight words like copying text.',
              })}
            </div>
          </li>
        </ul>
      ),
    },
    {
      q: intl.formatMessage({ id: 'homePage.faq.q2', defaultMessage: 'How to upload a video?' }),
      a: (
        <ul className={styles.faqListWrapper}>
          <li className={styles.faqListItem}>
            <span className={styles.faqBulletNumber}>1</span>
            <div>
              {intl.formatMessage({
                id: 'homePage.faq.q2.step1',
                defaultMessage:
                  'Upload any video file (.mp4 or .mkv) with the movie title in the filename, or paste a YouTube link.',
              })}
            </div>
          </li>
          <li className={styles.faqListItem}>
            <span className={styles.faqBulletNumber}>2</span>
            <div>
              {intl.formatMessage({
                id: 'homePage.faq.q2.step2',
                defaultMessage:
                  'Choose matching subtitles from the suggested list, or upload your own .srt file.',
              })}
            </div>
          </li>
          <li className={styles.faqListItem}>
            <span className={styles.faqBulletNumber}>3</span>
            <div>
              {intl.formatMessage({
                id: 'homePage.faq.q2.step3',
                defaultMessage:
                  'Watch and highlight unfamiliar words or whole phrases with your cursor (just like copying text).',
              })}
            </div>
          </li>
          <li className={styles.faqListItem}>
            <span className={styles.faqBulletNumber}>4</span>
            <div>
              {intl.formatMessage({
                id: 'homePage.faq.q2.step4',
                defaultMessage:
                  'Save words directly into your smart SRS dictionary with translation, context, and audio.',
              })}
            </div>
          </li>
        </ul>
      ),
    },
    {
      q: intl.formatMessage({
        id: 'homePage.faq.q4',
        defaultMessage: 'What is Active Listening Mode and default subtitle blur?',
      }),
      a: (
        <>
          {intl.formatMessage({
            id: 'homePage.faq.a4',
            defaultMessage:
              'Subtitles blur by default so you listen to native speech before reading. Hover over the subtitle or tap on mobile to reveal it. You can also turn on a 2-second subtitle delay in the player settings.',
          })}{' '}
          <a href="https://www.youtube.com/watch?v=uH1aDCjypKg" target="_blank" rel="noopener noreferrer">
            YouTube demo
          </a>
        </>
      ),
    },
    {
      q: intl.formatMessage({
        id: 'homePage.faq.q5',
        defaultMessage: 'What makes the Smart Dictionary special?',
      }),
      a: (
        <>
          {intl.formatMessage({
            id: 'homePage.faq.a5',
            defaultMessage:
              'SubStreamEdu analyzes sentence context to translate idioms and phrasal verbs accurately. Every saved word includes pronunciation audio, phonetics, and the video timestamp, scheduled for review with the FSRS algorithm.',
          })}{' '}
          <a href="https://youglish.com/" target="_blank" rel="noopener noreferrer">
            YouGlish
          </a>
        </>
      ),
    },
    {
      q: intl.formatMessage({
        id: 'homePage.faq.q6',
        defaultMessage: 'How do reviews work in Telegram?',
      }),
      a: intl.formatMessage({
        id: 'homePage.faq.a6',
        defaultMessage:
          'Your dictionary connects directly to the Telegram bot. Each morning the bot sends review flashcards, quick quizzes, and progress stats.',
      }),
    },
  ];
}

export const ORGANIZATION_JSON_LD = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'Organization',
      '@id': 'https://substreamedu.com/#organization',
      name: 'SubStreamEdu',
      url: 'https://substreamedu.com',
      logo: {
        '@type': 'ImageObject',
        url: 'https://substreamedu.com/logo512.png',
      },
      sameAs: [
        'https://twitter.com/substreamedu',
        'https://youtube.com/substreamedu',
        'https://t.me/substreamedu',
      ],
      contactPoint: {
        '@type': 'ContactPoint',
        email: 'support@substreamedu.com',
        contactType: 'customer service',
      },
    },
    {
      '@type': 'WebSite',
      '@id': 'https://substreamedu.com/#website',
      url: 'https://substreamedu.com/',
      name: 'SubStreamEdu',
      publisher: { '@id': 'https://substreamedu.com/#organization' },
      inLanguage: 'en',
    },
    {
      '@type': 'SoftwareApplication',
      '@id': 'https://substreamedu.com/#app',
      name: 'SubStreamEdu',
      url: 'https://substreamedu.com/',
      applicationCategory: 'EducationalApplication',
      operatingSystem: 'Web',
      description:
        'AI-powered English learning platform with active listening for movies, YouTube, synchronized song lyrics, graded books, contextual phrase translation, and FSRS spaced-repetition flashcards.',
      publisher: { '@id': 'https://substreamedu.com/#organization' },
      offers: [
        {
          '@type': 'Offer',
          name: 'Free',
          price: '0',
          priceCurrency: 'USD',
        },
        ...(isPricingEnabled()
          ? [
              { '@type': 'Offer', name: 'Premium Monthly', price: '10', priceCurrency: 'USD' },
              { '@type': 'Offer', name: 'Lifetime', price: '100', priceCurrency: 'USD' },
            ]
          : []),
      ],
    },
  ],
};

export const FAQ_JSON_LD = {
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: [
    {
      '@type': 'Question',
      name: 'Is it free?',
      acceptedAnswer: { '@type': 'Answer', text: freeAnswer() },
    },
    {
      '@type': 'Question',
      name: 'What content can I learn with in SubStreamEdu?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'YouTube: paste any video, podcast, interview, or lecture link. Movies & Series: your own files (.mp4, .mkv, .srt). Music & Songs: learn English with synchronized lyrics. Custom & AI Texts: type or paste text, or generate interactive stories tailored to your CEFR level (A1-C1) and topic. Subtitles & Books as Text: read full movie transcripts or graded EPUB/TXT books as interactive text.',
      },
    },
    {
      '@type': 'Question',
      name: 'How to upload a video?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Upload any video file (.mp4 or .mkv) with the movie title in the filename, or paste a YouTube link. Choose matching subtitles from the suggested list, or upload your own .srt file. Watch and highlight unfamiliar words or whole phrases with your cursor. Save words directly into your smart SRS dictionary with translation, context, and audio.',
      },
    },
    {
      '@type': 'Question',
      name: 'What is Active Listening Mode and default subtitle blur?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Subtitles blur by default so you listen to native speech before reading. Hover over the subtitle or tap on mobile to reveal it. You can also turn on a 2-second subtitle delay in the player settings.',
      },
    },
    {
      '@type': 'Question',
      name: 'What makes the Smart Dictionary special?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'SubStreamEdu analyzes sentence context to translate idioms and phrasal verbs accurately. Every saved word includes pronunciation audio, phonetics, and the video timestamp, scheduled for review with the FSRS algorithm.',
      },
    },
    {
      '@type': 'Question',
      name: 'How do reviews work in Telegram?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Your dictionary connects directly to the Telegram bot. Each morning the bot sends review flashcards, quick quizzes, and progress stats.',
      },
    },
  ],
};


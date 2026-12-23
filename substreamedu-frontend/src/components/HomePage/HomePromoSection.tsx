import React, { useState } from 'react';
import { DemoLink } from './DemoLink';
import { FormattedMessage, useIntl } from 'react-intl';
import { usePromoPlayback } from './usePromoPlayback';
import { isUsageLimitsEnabled } from '../../constants/featureFlags';
import styles from './HomePromoSection.module.css';

export interface PromoChapter {
  readonly id: string;
  readonly index: string;
  readonly titleId: string;
  readonly title: string;
  readonly descriptionId: string;
  readonly description: string;
  readonly startSec: number;
  readonly endSec: number;
}

export const PROMO_DURATION_SEC = 14.4;

export interface PromoVideoAssets {
  readonly src: string;
  readonly poster: string;
}

export function getPromoVideoAssets(locale: string): PromoVideoAssets {
  const primary = locale.trim().toLowerCase().split(/[-_]/)[0];
  if (primary === 'uk') {
    return { src: '/promo_uk.mp4', poster: '/promo-poster-uk.jpg' };
  }
  if (primary === 'ru') {
    return { src: '/promo_ru.mp4', poster: '/promo-poster-ru.jpg' };
  }
  return { src: '/promo_en.mp4', poster: '/promo-poster-en.jpg' };
}

export const PROMO_CHAPTERS: readonly PromoChapter[] = [
  {
    id: 'video-player',
    index: '01',
    titleId: 'homePage.promo.ch1.title',
    title: 'Instant Phrase Translation',
    descriptionId: 'homePage.promo.ch1.desc',
    description: 'Highlight any phrase in movie or YouTube subtitles and save it in one click.',
    startSec: 0,
    endSec: 4.5,
  },
  {
    id: 'smart-player',
    index: '02',
    titleId: 'homePage.promo.ch2.title',
    title: 'Smart Listening Controls',
    descriptionId: 'homePage.promo.ch2.desc',
    description: 'Blur subtitles until hover, delay text by 2 seconds, and auto-skip pauses at 2x.',
    startSec: 4.5,
    endSec: 9.9,
  },
  {
    id: 'srs-cards',
    index: '03',
    titleId: 'homePage.promo.ch3.title',
    title: 'Swipe SRS Flashcards',
    descriptionId: 'homePage.promo.ch3.desc',
    description: 'Review saved expressions with scene context using spaced repetition.',
    startSec: 9.9,
    endSec: PROMO_DURATION_SEC,
  },
];

export function getActiveChapterIndex(currentTime: number): number {
  for (let i = PROMO_CHAPTERS.length - 1; i >= 0; i -= 1) {
    if (currentTime >= PROMO_CHAPTERS[i].startSec) {
      return i;
    }
  }
  return 0;
}

export function getChapterProgressRatio(currentTime: number, chapter: PromoChapter): number {
  const span = chapter.endSec - chapter.startSec;
  if (span <= 0) return 0;
  return Math.max(0, Math.min(1, (currentTime - chapter.startSec) / span));
}

export function getChapterProgressPercent(currentTime: number, chapter: PromoChapter): number {
  return Math.round(getChapterProgressRatio(currentTime, chapter) * 100);
}

export function formatPromoTime(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export const HomePromoSection: React.FC = () => {
  const intl = useIntl();
  const { locale } = intl;
  const promoAssets = getPromoVideoAssets(locale);

  const videoRef = usePromoPlayback();
  const [time, setTime] = useState(0);
  const activeChapterIdx = getActiveChapterIndex(time);
  const [failed, setFailed] = useState(false);

  const handleChapterSelect = (chapter: PromoChapter) => {
    const video = videoRef.current;
    if (!video || failed) return;
    video.currentTime = chapter.startSec;
    setTime(chapter.startSec);
    const bounds = video.getBoundingClientRect();
    if (bounds.top < 0 || bounds.bottom > window.innerHeight) {
      video.scrollIntoView?.({ block: 'center', behavior: 'auto' });
    }
    video.play()?.catch(() => { /* The user can retry with native controls. */ });
  };

  return (
    <section
      className={styles.section}
      aria-labelledby="home-promo-heading"
      data-testid="home-promo-section"
    >
      <div className={styles.container}>
        <div className={styles.grid} data-unavailable={failed}>
          <div className={styles.editorialCol}>
            <h1 id="home-promo-heading" className={styles.heading}>
              <FormattedMessage
                id="homePage.hero.title"
                defaultMessage="Learn English from content you love."
              />
            </h1>

            <p className={styles.sub}>
              <FormattedMessage
                id="homePage.hero.subtitle"
                defaultMessage="Watch a scene, select a phrase like you would to copy it, and see what it means in context."
              />
            </p>

            <div className={styles.ctaBlock}>
              <DemoLink placement="hero" />
              <p className={styles.metaNote}>
                {isUsageLimitsEnabled() ? (
                  <FormattedMessage
                    id="homePage.hero.metaLimits"
                    defaultMessage="Includes 100 free contextual translations on signup."
                  />
                ) : (
                  <FormattedMessage
                    id="homePage.hero.metaBeta"
                    defaultMessage="Free during open beta — unlimited translations and dictionary saves."
                  />
                )}
              </p>
            </div>

          </div>
          <ol className={styles.chapters} aria-labelledby="home-promo-heading">
            {PROMO_CHAPTERS.map((chapter, idx) => {
              const isActive = idx === activeChapterIdx;

              return (
                <li key={chapter.id}>
                  <button
                    type="button"
                    className={`${styles.chapterBtn} ${isActive ? styles.chapterBtnActive : ''}`}
                    disabled={failed}
                    aria-label={intl.formatMessage({ id: chapter.titleId, defaultMessage: chapter.title })}
                    onClick={() => handleChapterSelect(chapter)}
                    aria-current={isActive ? 'step' : undefined}
                  >
                    <span className={styles.chapterIndex}>{chapter.index}</span>
                    <span className={styles.chapterText}>
                      <span className={styles.chapterTitle}>
                        <FormattedMessage id={chapter.titleId} defaultMessage={chapter.title} />
                      </span>
                      <span className={styles.chapterDesc}>
                        <FormattedMessage
                          id={chapter.descriptionId}
                          defaultMessage={chapter.description}
                        />
                      </span>
                    </span>
                    {isActive && (
                      <span
                        className={styles.chapterProgress}
                        style={{ transform: `scaleX(${getChapterProgressRatio(time, chapter)})` }}
                        aria-hidden="true"
                      />
                    )}
                  </button>
                </li>
              );
            })}
          </ol>

          <div className={styles.stageCol} hidden={failed}>
            <div className={styles.phoneFrame}>
              <div className={styles.videoViewport}>
                <video
                  key={promoAssets.src}
                  ref={videoRef}
                  className={styles.video}
                  src={promoAssets.src}
                  poster={promoAssets.poster}
                  muted
                  loop
                  playsInline
                  controls
                  preload="none"
                  width={1080}
                  height={1920}
                  aria-label={intl.formatMessage({ id: 'homePage.promo.label', defaultMessage: 'Product promo video' })}
                  onError={() => setFailed(true)}
                  onTimeUpdate={event => setTime(event.currentTarget.currentTime)}
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default HomePromoSection;
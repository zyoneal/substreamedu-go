import React, { useRef, useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { FormattedMessage, useIntl } from 'react-intl';
import { ArrowRight } from 'lucide-react';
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

export const PROMO_DURATION_SEC = 25.5;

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
    startSec: 2.6,
    endSec: 7.5,
  },
  {
    id: 'smart-player',
    index: '02',
    titleId: 'homePage.promo.ch2.title',
    title: 'Smart Listening Controls',
    descriptionId: 'homePage.promo.ch2.desc',
    description: 'Blur subtitles until hover, delay text by 2 seconds, and auto-skip pauses at 2x.',
    startSec: 7.8,
    endSec: 12.8,
  },
  {
    id: 'srs-cards',
    index: '03',
    titleId: 'homePage.promo.ch3.title',
    title: 'Swipe SRS Flashcards',
    descriptionId: 'homePage.promo.ch3.desc',
    description: 'Review saved expressions with scene context using spaced repetition.',
    startSec: 13.2,
    endSec: 17.5,
  },
  {
    id: 'teacher-workspace',
    index: '04',
    titleId: 'homePage.promo.ch4.title',
    title: 'Teacher Workspace',
    descriptionId: 'homePage.promo.ch4.desc',
    description: 'Run student groups, annotate on a live board, and generate lessons from scenes.',
    startSec: 18.0,
    endSec: 22.5,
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
  const { locale } = useIntl();
  const promoAssets = getPromoVideoAssets(locale);

  const sectionRef = useRef<HTMLElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const progressBarRef = useRef<HTMLSpanElement>(null);

  const [activeChapterIdx, setActiveChapterIdx] = useState(0);

  const syncProgressDom = useCallback((time: number, chapterIdx: number) => {
    const bar = progressBarRef.current;
    if (!bar) return;
    const ratio = getChapterProgressRatio(time, PROMO_CHAPTERS[chapterIdx]);
    bar.style.transform = `scaleX(${ratio})`;
  }, []);

  const playVideo = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    const playPromise = video.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {});
    }
  }, []);

  useEffect(() => {
    let rafId = 0;

    const tick = () => {
      const video = videoRef.current;
      if (video && !video.paused && !video.ended) {
        const t = video.currentTime;
        const nextIdx = getActiveChapterIndex(t);
        setActiveChapterIdx((prev) => (prev === nextIdx ? prev : nextIdx));
        syncProgressDom(t, nextIdx);
      }
      rafId = window.requestAnimationFrame(tick);
    };

    if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
      rafId = window.requestAnimationFrame(tick);
    }

    return () => {
      if (rafId && typeof window !== 'undefined' && typeof window.cancelAnimationFrame === 'function') {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [syncProgressDom]);

  useEffect(() => {
    const video = videoRef.current;
    if (video) {
      syncProgressDom(video.currentTime, activeChapterIdx);
    }
  }, [activeChapterIdx, syncProgressDom]);

  useEffect(() => {
    const section = sectionRef.current;
    const video = videoRef.current;
    if (!section || !video) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (!prefersReducedMotion) {
      playVideo();
    }

    if (typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        if (entry.isIntersecting && !prefersReducedMotion) {
          playVideo();
        } else if (!entry.isIntersecting && !video.paused) {
          video.pause();
        }
      },
      { threshold: 0.35 }
    );

    observer.observe(section);
    return () => observer.disconnect();
  }, [playVideo]);

  const handleTogglePlay = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      playVideo();
    } else {
      video.pause();
    }
  };

  const handleChapterSelect = (chapter: PromoChapter) => {
    const video = videoRef.current;
    if (!video) return;
    video.currentTime = chapter.startSec;
    const nextIdx = getActiveChapterIndex(chapter.startSec);
    setActiveChapterIdx(nextIdx);
    syncProgressDom(chapter.startSec, nextIdx);
    playVideo();
  };

  return (
    <section
      ref={sectionRef}
      className={styles.section}
      aria-labelledby="home-promo-heading"
      data-testid="home-promo-section"
    >
      <div className={styles.container}>
        <div className={styles.grid}>
          <div className={styles.editorialCol}>
            <span className={styles.eyebrow}>
              <span className={styles.eyebrowDot} aria-hidden="true" />
              SubStreamEdu
            </span>

            <h1 id="home-promo-heading" className={styles.heading}>
              <FormattedMessage
                id="homePage.hero.title"
                defaultMessage="Learn English from content you love."
              />
            </h1>

            <p className={styles.sub}>
              <FormattedMessage
                id="homePage.hero.subtitle"
                defaultMessage="Listen to native speech before reading. Blur subtitles, delay text by two seconds, and highlight any phrase to translate in context."
              />
            </p>

            <div className={styles.ctaBlock}>
              <div className={styles.ctaRow}>
                <Link
                  to="/youtube-demo?onboarding=true"
                  className={styles.ctaLink}
                  data-cursor="action"
                  data-cursor-text="Try Free"
                >
                  <FormattedMessage
                    id="homePage.hero.ctaPrimary"
                    defaultMessage="Try with a YouTube video"
                  />
                  <ArrowRight size={14} aria-hidden="true" />
                </Link>
              </div>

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

            <ol className={styles.chapters} aria-label="Promo video chapters">
              {PROMO_CHAPTERS.map((chapter, idx) => {
                const isActive = idx === activeChapterIdx;

                return (
                  <li key={chapter.id} className={styles.chapterItem}>
                    <button
                      type="button"
                      className={`${styles.chapterBtn} ${isActive ? styles.chapterBtnActive : ''}`}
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
                          ref={progressBarRef}
                          className={styles.chapterProgress}
                          style={{ transform: 'scaleX(0)' }}
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  </li>
                );
              })}
            </ol>
          </div>

          <div className={styles.stageCol}>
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
                  preload="auto"
                  width={1080}
                  height={1920}
                  aria-label="SubStreamEdu 25-second product promo video"
                  onClick={handleTogglePlay}
                  onTimeUpdate={(e) => {
                    const t = e.currentTarget.currentTime;
                    const nextIdx = getActiveChapterIndex(t);
                    setActiveChapterIdx((prev) => (prev === nextIdx ? prev : nextIdx));
                    syncProgressDom(t, nextIdx);
                  }}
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

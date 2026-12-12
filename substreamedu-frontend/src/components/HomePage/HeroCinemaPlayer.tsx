import React, { useState } from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  Volume2,
  Maximize,
  Lightbulb,
  Eye,
  EyeOff,
  Check,
  Film,
} from 'lucide-react';
import PaginationDots, { type PaginationSlide } from '../ui/PaginationDots';
import styles from './HeroCinemaPlayer.module.css';

interface DemoScene {
  id: 'movies';
  title: string;
  timestamp: string;
  duration: string;
  progressPercent: number;
  grammarLabel: string;
  cefr: string;
  spokenPrefix: string;
  highlightWord: string;
  spokenSuffix: string;
  wordType: string;
  phonetics: string;
  translation: string;
  imageSrc: string;
}

const DEFAULT_SCENE: DemoScene = {
  id: 'movies',
  title: 'Interstellar (2014) · English Subtitles',
  timestamp: '01:14:28',
  duration: '02:49:00',
  progressPercent: 44,
  grammarLabel: 'Idiom / Phrase',
  cefr: 'A2',
  spokenPrefix: "Hey relax, it's ",
  highlightWord: 'no problem',
  spokenSuffix: ", I'll handle everything.",
  wordType: 'phrase',
  phonetics: '/ˌnoʊ ˈprɑː.bləm/',
  translation: 'без проблем',
  imageSrc: '/assets/interstellar_cinema_scene.jpg',
};

export const HeroCinemaPlayer: React.FC = () => {
  const [blurSubtitles, setBlurSubtitles] = useState<boolean>(true);
  const [delayActive, setDelayActive] = useState<boolean>(true);
  const [repeatActive, setRepeatActive] = useState<boolean>(false);
  const [showGrammar, setShowGrammar] = useState<boolean>(false);
  const [showSubtitles, setShowSubtitles] = useState<boolean>(true);
  const [isSaved, setIsSaved] = useState<boolean>(false);
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [isPopoverOpen, setIsPopoverOpen] = useState<boolean>(true);
  const [isCardRevealed, setIsCardRevealed] = useState<boolean>(false);
  const [cardRating, setCardRating] = useState<'again' | 'good' | null>(null);

  const scene = DEFAULT_SCENE;

  const handleSaveToggle = () => {
    setIsSaved((prev) => !prev);
  };

  const togglePlayPause = () => {
    setIsPlaying((prev) => !prev);
  };

  const toggleSubtitleBlur = () => {
    setBlurSubtitles((prev) => !prev);
    setIsPopoverOpen(true);
  };

  const slides: readonly PaginationSlide[] = [
    {
      id: 'watch-and-save',
      label: 'Highlight & save in context',
      content: (
        <div className={styles.videoContainer}>
          {/* Authentic Cinematic Backdrop with smooth film grading */}
          <div className={styles.sceneBackdropWrapper}>
            <picture>
              <source srcSet={scene.imageSrc.replace(/\.jpg$/i, '.webp')} type="image/webp" />
              <img
                key={scene.id}
                src={scene.imageSrc}
                alt={scene.title}
                width={1028}
                height={574}
                fetchPriority="high"
                decoding="async"
                className={`${styles.sceneBackdropImage} ${isPlaying ? styles.sceneImagePlaying : styles.sceneImagePaused}`}
              />
            </picture>
            <div className={styles.videoVignette} aria-hidden="true" />
          </div>

          {/* 1. TOP CONTROLS (Identical to VideoControlsOverlay.tsx) */}
          <div className={styles.topControls}>
            <div className={styles.topControlsLeft}>
              <div className={styles.videoTitleBadge}>
                <span className={styles.videoTitleDot} aria-hidden="true" />
                <span className={styles.videoTitleText}>{scene.title}</span>
              </div>
            </div>

            <div className={styles.topControlsRight}>
              <button
                type="button"
                className={`${styles.iconControlBtn} ${showGrammar ? styles.iconControlBtnActive : ''}`}
                onClick={() => setShowGrammar((prev) => !prev)}
                title="Grammar in this Video"
                aria-label="Grammar in this Video"
                aria-pressed={showGrammar}
              >
                <Lightbulb size={15} />
              </button>

              <button
                type="button"
                className={styles.iconControlBtn}
                onClick={() => setShowSubtitles((prev) => !prev)}
                title={showSubtitles ? 'Hide subtitles' : 'Show subtitles'}
                aria-label={showSubtitles ? 'Hide subtitles' : 'Show subtitles'}
                aria-pressed={!showSubtitles}
              >
                {showSubtitles ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>

              {/* Quick Pill: Blur toggle with active indicator */}
              <button
                type="button"
                className={`${styles.quickPillButton} ${blurSubtitles ? styles.activePill : ''}`}
                onClick={() => setBlurSubtitles((prev) => !prev)}
                aria-label={blurSubtitles ? 'Blur subtitles (active)' : 'Blur subtitles'}
                aria-pressed={blurSubtitles}
                title={blurSubtitles ? 'Subtitles blurred (Listening practice active)' : 'Blur subtitles'}
              >
                Blur
              </button>

              {/* Quick Pill: 2s delay toggle */}
              <button
                type="button"
                className={`${styles.quickPillButton} ${delayActive ? styles.activePill : ''}`}
                onClick={() => setDelayActive((prev) => !prev)}
                title="Delay subtitles by 2s (Listening practice)"
                aria-label={delayActive ? '-2s subtitle delay (active)' : 'Delay subtitles by 2 seconds'}
                aria-pressed={delayActive}
              >
                {delayActive ? '-2s' : 'Delay'}
              </button>

              {/* Quick Pill: 3x Repeat */}
              <button
                type="button"
                className={`${styles.quickPillButton} ${repeatActive ? styles.activePill : ''}`}
                onClick={() => setRepeatActive((prev) => !prev)}
                title="Repeat current subtitle 3 times"
                aria-label="3x repeat current subtitle"
                aria-pressed={repeatActive}
              >
                <RotateCcw size={11} aria-hidden="true" />
                <span>3x</span>
              </button>
            </div>
          </div>

          {/* 2. TRANSLATION POPOVER (Compact, floating cleanly ABOVE subtitle) */}
          {isPopoverOpen && showSubtitles && (
            <div className={styles.popover} role="dialog" aria-label="Contextual Translation Popover">
              <div className={styles.popoverArrow} aria-hidden="true" />

              <div className={styles.selectedTextRow}>
                <p className={styles.selectedText}>{scene.highlightWord}</p>
                <span className={styles.transcription}>[{scene.phonetics}]</span>
              </div>

              <div className={styles.mainTranslationRow}>
                <span className={styles.mainTranslationText}>{scene.translation}</span>
                <span className={styles.posTagSm}>{scene.wordType}</span>
              </div>

              <div className={styles.popoverActions}>
                {/* The iconic SubStreamEdu SAVE button with floppy disk icon */}
                <button
                  type="button"
                  className={`${styles.saveButton} ${isSaved ? styles.saveButtonSaved : ''}`}
                  onClick={handleSaveToggle}
                  aria-label={isSaved ? 'SAVED to dictionary' : 'SAVE word to dictionary'}
                  title={isSaved ? 'Saved to dictionary' : 'Add to dictionary'}
                >
                  <span>{isSaved ? 'SAVED' : 'SAVE'}</span>
                  <svg
                    width="15"
                    height="15"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z" />
                    <polyline points="17 21 17 13 7 13 7 21" />
                    <polyline points="7 3 7 8 15 8" />
                  </svg>
                </button>

                <button
                  type="button"
                  className={styles.closeButton}
                  onClick={() => setIsPopoverOpen(false)}
                  aria-label="Close popover"
                >
                  ×
                </button>
              </div>
            </div>
          )}

          {/* 3. SUBTITLES OVERLAY (Positioned at bottom, completely visible) */}
          {showSubtitles && (
            <div className={styles.subtitlesStage}>
              <div className={styles.currentSubtitleContainer}>
                {showGrammar && (
                  <div className={styles.grammarBadge} role="status" aria-label="Grammar Spotlight">
                    <span className={styles.grammarBadgeIconWrapper}>
                      <Lightbulb size={9} className={styles.grammarBadgeIcon} />
                    </span>
                    <span className={styles.grammarBadgeLabel}>{scene.grammarLabel}</span>
                    <span className={styles.grammarBadgeCefr}>{scene.cefr}</span>
                  </div>
                )}

                {/* Subtitle text with real hover unblur, keyboard support, and signature selection cursor */}
                <p
                  className={`${styles.currentSubtitle} ${blurSubtitles ? styles.isBlurred : ''}`}
                  onClick={toggleSubtitleBlur}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      toggleSubtitleBlur();
                    }
                  }}
                  role="button"
                  tabIndex={0}
                  aria-pressed={!blurSubtitles}
                  title={blurSubtitles ? 'Click or hover to reveal' : ''}
                >
                  <span className={styles.blurredContext}>{scene.spokenPrefix}</span>
                  <span className={styles.selectionHighlight}>
                    {scene.highlightWord}
                    <svg
                      className={styles.selectionCursor}
                      width="22"
                      height="22"
                      viewBox="0 0 24 24"
                      fill="none"
                      aria-hidden="true"
                    >
                      <path
                        d="M3 3l7.07 16.97 2.51-7.39 7.39-2.51L3 3z"
                        fill="var(--color-on-primary)"
                        stroke="var(--color-primary)"
                        strokeWidth="1.5"
                      />
                    </svg>
                  </span>
                  <span className={styles.blurredContext}>{scene.spokenSuffix}</span>
                </p>
              </div>
            </div>
          )}

          {/* 4. BOTTOM CONTROLS (Identical to VideoControlsOverlay.tsx) */}
          <div className={styles.bottomControls}>
            <button
              type="button"
              className={styles.controlButton}
              onClick={togglePlayPause}
              aria-label={isPlaying ? 'Pause' : 'Play'}
            >
              {isPlaying ? <Pause size={17} fill="currentColor" /> : <Play size={17} fill="currentColor" />}
            </button>

            <button type="button" className={styles.controlButton} aria-label="Volume">
              <Volume2 size={17} />
            </button>

            <div className={styles.timeCurrent}>{scene.timestamp}</div>

            <div
              className={styles.seekBarWrapper}
              role="slider"
              tabIndex={0}
              aria-label="Timeline scrubber"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={scene.progressPercent}
            >
              <div className={styles.seekBar}>
                <div
                  className={styles.seekBarProgress}
                  style={{ width: `${scene.progressPercent}%` }}
                />
              </div>
            </div>

            <div className={styles.timeDuration}>{scene.duration}</div>

            <button type="button" className={styles.controlButton} aria-label="Enter fullscreen">
              <Maximize size={17} />
            </button>
          </div>
        </div>
      ),
    },
    {
      id: 'review-as-flashcard',
      label: 'Review as FSRS flashcard',
      content: (
        <div className={styles.flashcardStage}>
          <div className={styles.flashcardTopBar}>
            <div className={styles.flashcardSourcePill}>
              <Film size={13} strokeWidth={2} />
              <span>Interstellar (2014) · {scene.timestamp}</span>
            </div>
            <div className={styles.flashcardMetaCounter}>FSRS · 1 / 12 due today</div>
          </div>

          <div className={styles.flashcardCard}>
            <div className={styles.flashcardHeader}>
              <span className={styles.flashcardTypeBadge}>{scene.wordType}</span>
              <span className={styles.flashcardCefrBadge}>{scene.cefr}</span>
            </div>

            <div className={styles.flashcardWord}>{scene.highlightWord}</div>
            <div className={styles.flashcardPhonetics}>[{scene.phonetics}]</div>

            <p className={styles.flashcardQuote}>
              &ldquo;{scene.spokenPrefix}
              <mark className={styles.flashcardQuoteMark}>{scene.highlightWord}</mark>
              {scene.spokenSuffix}&rdquo;
            </p>

            {!isCardRevealed ? (
              <button
                type="button"
                className={styles.flashcardRevealBtn}
                onClick={() => {
                  setIsCardRevealed(true);
                  setCardRating(null);
                }}
              >
                Tap to reveal translation
              </button>
            ) : (
              <div className={styles.flashcardAnswerBlock}>
                <div className={styles.flashcardTranslation}>{scene.translation}</div>

                {cardRating ? (
                  <div className={styles.flashcardRatedStatus} role="status">
                    <Check size={14} strokeWidth={2.5} />
                    <span>
                      {cardRating === 'good'
                        ? 'Scheduled in 3 days · 94% retention'
                        : 'Queued again in 10 min'}
                    </span>
                  </div>
                ) : (
                  <div className={styles.flashcardRatingRow}>
                    <button
                      type="button"
                      className={styles.flashcardAgainBtn}
                      onClick={() => setCardRating('again')}
                    >
                      <span>Again</span>
                      <span className={styles.flashcardInterval}>10m</span>
                    </button>
                    <button
                      type="button"
                      className={styles.flashcardGoodBtn}
                      onClick={() => setCardRating('good')}
                    >
                      <span>Good</span>
                      <span className={styles.flashcardInterval}>3d</span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      ),
    },
  ];

  return (
    <div
      className={styles.playerWrapper}
      data-testid="hero-cinema-player"
      role="region"
      aria-label="SubStreamEdu VideoPlayer Interactive Preview"
    >
      <div className={styles.playerAmbientGlow} aria-hidden="true" />
      <PaginationDots
        slides={slides}
        autoAdvanceMs={6500}
        userPauseMs={12000}
        ariaLabel="SubStreamEdu learning loop steps"
      />
    </div>
  );
};

export default HeroCinemaPlayer;

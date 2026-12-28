import React, { useEffect, useRef, useState } from 'react';
import { FormattedMessage, useIntl } from 'react-intl';
import { ArrowDown, BookOpen, Clapperboard, Music, Youtube } from 'lucide-react';
import { isUsageLimitsEnabled } from '../../constants/featureFlags';
import { DemoLink } from './DemoLink';
import { startScene, SceneEngine } from './scene/engine';
import { meaningsFor, PHRASES } from './scene/phrases';
import styles from './HomeScene.module.css';

const TABS = [
  { id: 'nav.Movies', name: 'Movies', Icon: Clapperboard },
  { id: '', name: 'YouTube', Icon: Youtube },
  { id: 'nav.Books', name: 'Books', Icon: BookOpen },
  { id: 'nav.Songs', name: 'Songs', Icon: Music },
] as const;

const prefersReducedMotion = () =>
  typeof window.matchMedia === 'function' && Boolean(window.matchMedia('(prefers-reduced-motion: reduce)')?.matches);

export function HomeScene() {
  const intl = useIntl();
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const phrase = useRef<HTMLButtonElement>(null);
  const day = useRef<HTMLSpanElement>(null);
  const engine = useRef<SceneEngine | null>(null);
  const intlRef = useRef(intl);
  intlRef.current = intl;

  const [active, setActive] = useState(0);
  const [display, setDisplay] = useState<'loading' | 'scene' | 'fallback'>('loading');
  const [revealed, setRevealed] = useState(false);
  const meanings = meaningsFor(intl.locale);

  useEffect(() => {
    if (navigator.userAgent === 'ReactSnap') return; // The static snapshot must not keep one frame's styles.
    if (!root.current || !canvas.current || !stage.current || !phrase.current || !day.current) return;
    const scene = startScene(
      { root: root.current, canvas: canvas.current, stage: stage.current, phrase: phrase.current, day: day.current, page: document.documentElement },
      {
        meanings, reducedMotion: prefersReducedMotion(), onPhrase: setActive, onReveal: setRevealed,
        onReady: ready => setDisplay(ready ? 'scene' : 'fallback'),
        formatDay: number => intlRef.current.formatMessage({ id: 'homePage.scene.day', defaultMessage: 'Day {day}' }, { day: number }),
      },
    );
    engine.current = scene;
    return () => {
      scene.dispose();
      engine.current = null;
      setActive(0);
      setDisplay('loading');
      setRevealed(false);
    };
  }, [meanings]);

  const { before, text, lines } = PHRASES[active];
  const meaning = meanings[active];

  return (
    <div ref={root} className={styles.scene}>
      <div className={styles.track}>
        <canvas ref={canvas} className={styles.canvas} data-ready={display === 'scene'} aria-hidden="true" />
      </div>

      <section className={styles.hero} aria-labelledby="home-heading" data-testid="home-hero">
        <div className={`${styles.pin} ${styles.first}`} data-chapter="hero">
          <div className={styles.intro}>
            <h1 id="home-heading">
              <FormattedMessage id="homePage.hero.title" defaultMessage="Learn English from content you love." />
            </h1>
            <p>
              <FormattedMessage
                id="homePage.hero.subtitle"
                defaultMessage="Tap the underlined phrase to see what it means here."
              />
            </p>
          </div>
          <div className={styles.start}>
            <div className={styles.actions}>
              <DemoLink placement="hero" />
              <a href="#try-phrase">
                <FormattedMessage id="homePage.hero.lesson" defaultMessage="First lesson" />
                <ArrowDown size={16} aria-hidden="true" />
              </a>
            </div>
            <p>
              {isUsageLimitsEnabled()
                ? <FormattedMessage id="homePage.hero.metaLimits" defaultMessage="Includes 100 free contextual translations on signup." />
                : <FormattedMessage id="homePage.hero.metaBeta" defaultMessage="Try a video with subtitles. No account needed." />}
            </p>
          </div>
          <div ref={stage} className={styles.stage} aria-hidden="true">
            {display === 'fallback' && (
              <div className={styles.flat}>
                <span lang="en">{lines[0]}<br />{lines[1]}</span>
                <span>{meaning.lines[0]}<br />{meaning.lines[1]}</span>
              </div>
            )}
          </div>
          <div className={styles.demo}>
            <p className={styles.subtitle} lang="en">
              {before}
              <button ref={phrase} type="button" className={styles.phrase} data-text={text}
                aria-expanded={revealed} aria-controls="home-meaning">{text}</button>
            </p>
            <p id="home-meaning" aria-hidden={!revealed} className={styles.meaning}>{meaning.text}</p>
          </div>
          <div className={styles.tabs}>
            {TABS.map(({ name, id, Icon }, i) => (
              <button key={name} type="button" data-tab={i} aria-pressed={active === i}
                onClick={() => engine.current?.select(i)}>
                <Icon size={20} aria-hidden="true" />
                {id ? intl.formatMessage({ id, defaultMessage: name }) : name}
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className={styles.memory}>
        <div className={styles.pin} data-chapter="memory">
          <div className={styles.text}>
            <h2><FormattedMessage id="homePage.scene.memoryTitle" defaultMessage="When to review" /></h2>
            <p>
              <FormattedMessage id="homePage.scene.memoryText"
                defaultMessage="Your answers determine when each phrase appears again." />
            </p>
          </div>
          <p className={styles.day} aria-hidden="true">
            <span ref={day} />
            <small><FormattedMessage id="homePage.scene.review" defaultMessage="Time to review" /></small>
          </p>
        </div>
      </section>

      <section className={styles.city}>
        <div className={styles.pin} data-chapter="city">
          <div className={`${styles.text} ${styles.plate}`}>
            <h2><FormattedMessage id="homePage.scene.cityTitle" defaultMessage="Your dictionary grows like a city" /></h2>
            <a href="#try-phrase"><FormattedMessage id="homePage.scene.cityAction" defaultMessage="Add your first phrase" /></a>
          </div>
        </div>
      </section>
    </div>
  );
}

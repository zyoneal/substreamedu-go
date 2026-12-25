import React, { useEffect, useRef, useState } from 'react';
import { FormattedMessage, useIntl } from 'react-intl';
import { Pause, Play, Volume2, VolumeX } from 'lucide-react';
import { isUsageLimitsEnabled } from '../../constants/featureFlags';
import { DemoLink } from './DemoLink';
import { startScene, SceneEngine } from './scene/engine';
import { meaningsFor, PHRASES } from './scene/phrases';
import styles from './HomeScene.module.css';

const TABS = [
  { id: 'nav.Movies', name: 'Movies' },
  { id: '', name: 'YouTube' },
  { id: 'nav.Books', name: 'Books' },
  { id: 'nav.Songs', name: 'Songs' },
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
  const [paused, setPaused] = useState(prefersReducedMotion);
  const [sound, setSound] = useState(false);
  const [drawing, setDrawing] = useState<boolean | null>(null);
  const meanings = meaningsFor(intl.locale);

  useEffect(() => {
    if (navigator.userAgent === 'ReactSnap') return; // The static snapshot must not keep one frame's styles.
    if (!root.current || !canvas.current || !stage.current || !phrase.current || !day.current) return;
    const scene = startScene(
      { root: root.current, canvas: canvas.current, stage: stage.current, phrase: phrase.current, day: day.current, page: document.documentElement },
      {
        meanings, reducedMotion: prefersReducedMotion(), onPhrase: setActive, onReady: setDrawing,
        formatDay: number => intlRef.current.formatMessage({ id: 'homePage.scene.day', defaultMessage: 'Day {day}' }, { day: number }),
      },
    );
    engine.current = scene;
    return () => {
      scene.dispose();
      engine.current = null;
      setActive(0);
      setPaused(prefersReducedMotion());
      setSound(false);
      setDrawing(null);
    };
  }, [meanings]);

  const pause = (next: boolean) => {
    engine.current?.setPaused(next);
    setPaused(next);
  };
  const { before, text, lines } = PHRASES[active];
  const meaning = meanings[active];

  return (
    <div ref={root} className={styles.scene}>
      <div className={styles.track}>
        <canvas ref={canvas} className={styles.canvas} data-ready={drawing === true} aria-hidden="true" />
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
                defaultMessage="Watch a scene, select a phrase like you would to copy it, and see what it means in context."
              />
            </p>
          </div>
          <div className={styles.start}>
            <DemoLink placement="hero" />
            <p>
              {isUsageLimitsEnabled()
                ? <FormattedMessage id="homePage.hero.metaLimits" defaultMessage="Includes 100 free contextual translations on signup." />
                : <FormattedMessage id="homePage.hero.metaBeta" defaultMessage="Free during open beta — unlimited translations and dictionary saves." />}
            </p>
          </div>
          <div ref={stage} className={styles.stage} aria-hidden="true">
            {drawing === false && (
              <div className={styles.flat}>
                <span lang="en">{lines[0]}<br />{lines[1]}</span>
                <span>{meaning.lines[0]}<br />{meaning.lines[1]}</span>
              </div>
            )}
          </div>
          <div className={styles.demo}>
            <p className={styles.subtitle} lang="en">
              {before}
              <button ref={phrase} type="button" className={styles.phrase} data-text={text}>{text}</button>
            </p>
            <p className={styles.meaning}>{meaning.text}</p>
          </div>
          <div className={styles.tabs}>
            {TABS.map((tab, i) => (
              <button key={tab.name} type="button" data-tab={i} aria-pressed={active === i}
                onClick={() => { engine.current?.select(i); if (!prefersReducedMotion()) pause(false); }}>
                {tab.id ? intl.formatMessage({ id: tab.id, defaultMessage: tab.name }) : tab.name}
              </button>
            ))}
            <span className={styles.controls}>
              <button type="button" onClick={() => pause(!paused)}
                aria-label={paused
                  ? intl.formatMessage({ id: 'homePage.scene.play', defaultMessage: 'Play the demo' })
                  : intl.formatMessage({ id: 'homePage.scene.pause', defaultMessage: 'Pause the demo' })}>
                {paused ? <Play size={20} strokeWidth={1.75} aria-hidden="true" /> : <Pause size={20} strokeWidth={1.75} aria-hidden="true" />}
              </button>
              <button type="button" aria-pressed={sound}
                onClick={() => { engine.current?.setSound(!sound); setSound(!sound); }}
                aria-label={intl.formatMessage({ id: 'homePage.scene.sound', defaultMessage: 'Sound' })}>
                {sound ? <Volume2 size={20} strokeWidth={1.75} aria-hidden="true" /> : <VolumeX size={20} strokeWidth={1.75} aria-hidden="true" />}
              </button>
            </span>
          </div>
        </div>
      </section>

      <section className={styles.memory}>
        <div className={styles.pin} data-chapter="memory">
          <div className={styles.text}>
            <h2><FormattedMessage id="homePage.scene.memoryTitle" defaultMessage="Memory crumbles" /></h2>
            <p>
              <FormattedMessage id="homePage.scene.memoryText"
                defaultMessage="We bring a phrase back just as it starts to fade. Every review makes it last longer." />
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

import React, { useEffect, useRef, useState } from 'react';
import { prefersReducedMotion } from '../../PhraseStage/usePhraseStage';
import { subtitleSize } from './hall.logic';
import styles from './VideoHall.module.css';

interface Props {
  /** English and its other side. */
  sides: readonly [string, string];
  /** Is the other side English too? */
  bothEnglish?: boolean;
  label: string;
}

/** A subtitle as a solid bar before the screen. It arrives as a translation and rolls to English once; a press rolls it back. */
export function SubtitleBar({ sides, bothEnglish, label }: Props) {
  const [turned, setTurned] = useState(() => !prefersReducedMotion());
  const intro = useRef<number>();
  useEffect(() => {
    if (!prefersReducedMotion()) intro.current = window.setTimeout(() => setTurned(false), 1500);
    return () => window.clearTimeout(intro.current);
  }, []);

  const face = (text: string, className: string, english: boolean) => {
    const { size, rows } = subtitleSize(text);
    return (
      <span className={className} data-rows={rows} lang={english ? 'en' : undefined} style={{ fontSize: `calc(var(--w) * ${size.toFixed(4)})` }}>
        <span>{text}</span>
      </span>
    );
  };

  return (
    <div className={styles.subtitle}>
      <span className={styles.bar} data-turned={turned} aria-hidden="true">
        {face(sides[0], styles.barFront, true)}
        {face(sides[1], styles.barSide, Boolean(bothEnglish))}
        <span className={styles.barUnder} />
        <span className={styles.barBack} />
        <span className={styles.barCap} />
      </span>
      <button type="button" className={styles.roll} aria-pressed={turned} aria-label={label} onClick={() => { window.clearTimeout(intro.current); setTurned(value => !value); }} />
      <span className="sr-only" aria-live="polite" lang={turned && !bothEnglish ? undefined : 'en'}>{sides[turned ? 1 : 0]}</span>
    </div>
  );
}

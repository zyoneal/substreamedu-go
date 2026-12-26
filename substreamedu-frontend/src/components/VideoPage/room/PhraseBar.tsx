import React, { forwardRef, HTMLAttributes, useLayoutEffect, useMemo, useRef } from 'react';
import styles from './PlayerRoom.module.css';

interface Props extends Omit<HTMLAttributes<HTMLDivElement>, 'children'> {
  /** The phrase, the same phrase before it was looked at, or its translation. */
  face: 'front' | 'hidden' | 'back';
  /** The visitor watches without subtitles. */
  off: boolean;
  /** The phrase that stays hidden until it is looked at; empty when nothing is hidden. */
  text: string;
  /** The phrase in front. */
  phrase: string;
  size: number;
  back: string;
  backLanguage?: string;
  /** The mouse moves over the words. */
  onPeek?: () => void;
  children: React.ReactNode;
}

const SMALLEST = 10;

/** Makes the letters of one side smaller until the whole text stands on it: nobody scrolls a subtitle. */
export function fitText(side: HTMLElement, size: number) {
  side.style.removeProperty('--size');
  const { paddingTop, paddingBottom } = getComputedStyle(side);
  const room = side.clientHeight - (parseFloat(paddingTop) || 0) - (parseFloat(paddingBottom) || 0);
  const height = () => {
    const parts = (Array.from(side.children) as HTMLElement[]).filter(part => getComputedStyle(part).position !== 'absolute');
    return Math.max(...parts.map(part => part.offsetTop + part.offsetHeight)) - Math.min(...parts.map(part => part.offsetTop));
  };
  for (let letter = size; letter > SMALLEST && height() > room;) {
    letter -= 0.5;
    side.style.setProperty('--size', `${letter}px`);
  }
}

/** The subtitle as a solid bar in front of the screen: it turns to the phrase, to its translation and away (Spec 202). */
export const PhraseBar = forwardRef<HTMLDivElement, Props>(function PhraseBar(
  { face, off, text, phrase, size, back, backLanguage, onPeek, children, ...handlers }, ref) {
  const lines = useMemo(() => text.split('\n').map(line => line.split(/\s+/).filter(Boolean)), [text]);
  const solid = useRef<HTMLDivElement>(null);
  const fitted = useRef('');
  // Without a list of dependencies: the grammar mark comes later than the phrase, and the bar changes with the window.
  useLayoutEffect(() => {
    if (!solid.current) return;
    const [front, hidden, behind] = Array.from(solid.current.children) as HTMLElement[];
    const key = [phrase, text, back, face, size, solid.current.clientWidth, solid.current.clientHeight, front.childElementCount].join('|');
    if (key === fitted.current) return;
    fitted.current = key;
    // A message about the subtitles keeps its own size.
    fitText(front, front.querySelector(`.${styles.currentSubtitle}`) ? size : 0);
    fitText(hidden, size);
    fitText(behind, size);
  });
  return (
    <div ref={ref} className={styles.currentSubtitleContainer} data-face={face} data-off={off} {...handlers}>
      <div ref={solid} className={styles.solid} style={{ '--size': `${size}px` } as React.CSSProperties}>
        <div className={styles.front}>{children}</div>
        <div className={styles.hidden} aria-hidden="true">
          <div onMouseMove={onPeek}>
            {lines.map((words, line) => (
              <span key={line} className={styles.row}>
                {words.map((word, index) => <i key={index} style={{ width: `${(word.length * 0.5).toFixed(1)}em` }} />)}
              </span>
            ))}
          </div>
        </div>
        <div className={styles.back} aria-live="polite" lang={backLanguage}><span>{face === 'back' ? back : ''}</span></div>
        <div className={styles.rear} />
        <div className={styles.cap} />
      </div>
    </div>
  );
});

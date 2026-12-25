import React, { forwardRef, HTMLAttributes, useMemo } from 'react';
import styles from './PlayerRoom.module.css';

interface Props extends Omit<HTMLAttributes<HTMLDivElement>, 'children'> {
  /** The phrase, the same phrase before it was looked at, or its translation. */
  face: 'front' | 'hidden' | 'back';
  /** The visitor watches without subtitles. */
  off: boolean;
  /** The phrase that stays hidden until it is looked at; empty when nothing is hidden. */
  text: string;
  size: number;
  back: string;
  backLanguage?: string;
  /** The mouse moves over the words. */
  onPeek?: () => void;
  children: React.ReactNode;
}

/** The subtitle as a solid bar in front of the screen: it turns to the phrase, to its translation and away (Spec 202). */
export const PhraseBar = forwardRef<HTMLDivElement, Props>(function PhraseBar(
  { face, off, text, size, back, backLanguage, onPeek, children, ...handlers }, ref) {
  const lines = useMemo(() => text.split('\n').map(line => line.split(/\s+/).filter(Boolean)), [text]);
  return (
    <div ref={ref} className={styles.currentSubtitleContainer} data-face={face} data-off={off} {...handlers}>
      <div className={styles.solid} style={{ '--size': `${size}px` } as React.CSSProperties}>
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

import React, { forwardRef, HTMLAttributes, useLayoutEffect, useMemo, useRef, useState } from 'react';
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

/** The subtitle as a solid bar in front of the screen: it turns to the phrase, to its translation and away (Spec 202). */
export const PhraseBar = forwardRef<HTMLDivElement, Props>(function PhraseBar(
  { face, off, text, phrase, size, back, backLanguage, onPeek, children, ...handlers }, ref) {
  const lines = useMemo(() => text.split('\n').map(line => line.split(/\s+/).filter(Boolean)), [text]);
  // Only a text that really does not fit scrolls: where scroll bars are always visible, one would stand beside every phrase.
  const solid = useRef<HTMLDivElement>(null);
  const [isLong, setIsLong] = useState(false);
  useLayoutEffect(() => {
    const shown = face === 'hidden' ? null
      : solid.current?.querySelector(face === 'back' ? `.${styles.back} > span` : `.${styles.currentSubtitle}`);
    // Letters alone may stand out of their line by a few pixels.
    setIsLong(!!shown && shown.scrollHeight - shown.clientHeight > size / 2);
  }, [phrase, back, face, size]);
  return (
    <div ref={ref} className={styles.currentSubtitleContainer} data-face={face} data-off={off} data-long={isLong} {...handlers}>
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

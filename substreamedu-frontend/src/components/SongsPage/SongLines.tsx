import React, { Fragment, memo, useEffect, useMemo, useRef } from 'react';
import type { YouTubePlayer } from 'react-youtube';
import type { TimedLine } from '../../services/FreeLyricsService';
import type { DictionaryMatchIndex } from '../../utils/englishMorphology';
import { prefersReducedMotion } from '../PhraseStage/usePhraseStage';
import { highlightedText } from '../shared/HighlightedText';
import { useSungLine } from './useTimedLyrics';
import styles from './Songs.module.css';

/** A smooth scroll of our own may not be taken for the hand of the reader. */
const OWN_SCROLL_MS = 900;

interface Props {
  lines: readonly TimedLine[];
  player: YouTubePlayer;
  index: DictionaryMatchIndex;
  /** The page stands still, a translation is being read. */
  hold: boolean;
}

/** In sight means below the video, which covers the top of the page in narrow windows. */
function inSight(line: Element): boolean {
  const { top, bottom } = line.getBoundingClientRect();
  return top >= (parseFloat(getComputedStyle(line).scrollMarginTop) || 0) && bottom <= window.innerHeight;
}

/** The words of a song with the line that is sung now (Spec 241). The page follows it until the reader scrolls away. */
export const SongLines = memo(function SongLines({ lines, player, index, hold }: Props) {
  const sung = useSungLine(player, lines);
  const sungRef = useRef<HTMLSpanElement>(null);
  const follows = useRef(true);
  const pressed = useRef(false);
  const ownScrollUntil = useRef(0);
  const texts = useMemo(() => lines.map(line => highlightedText(line.text, index, styles.highlightedText)), [lines, index]);

  useEffect(() => {
    const scrolled = () => {
      if (Date.now() > ownScrollUntil.current && sungRef.current) follows.current = inSight(sungRef.current);
    };
    const byHand = () => { ownScrollUntil.current = 0; };
    const press = () => { pressed.current = true; };
    const release = () => { pressed.current = false; };
    window.addEventListener('scroll', scrolled, { passive: true });
    window.addEventListener('wheel', byHand, { passive: true });
    window.addEventListener('touchmove', byHand, { passive: true });
    window.addEventListener('pointerdown', press);
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);
    return () => {
      window.removeEventListener('scroll', scrolled);
      window.removeEventListener('wheel', byHand);
      window.removeEventListener('touchmove', byHand);
      window.removeEventListener('pointerdown', press);
      window.removeEventListener('pointerup', release);
      window.removeEventListener('pointercancel', release);
    };
  }, []);

  useEffect(() => {
    const line = sungRef.current;
    if (!line || hold || pressed.current || !follows.current) return;
    ownScrollUntil.current = Date.now() + OWN_SCROLL_MS;
    line.scrollIntoView({ block: 'center', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  }, [sung, hold]);

  return (
    <span data-singing={sung >= 0}>
      {lines.map((line, at) => (
        // The line breaks stay in the text: a selection is found by its place in the whole song.
        <Fragment key={at}>
          {at > 0 && '\n'}
          <span ref={at === sung ? sungRef : undefined} className={styles.line} aria-current={at === sung ? 'true' : undefined}>{texts[at]}</span>
        </Fragment>
      ))}
    </span>
  );
});

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useIntl } from 'react-intl';
import { prefersReducedMotion } from '../PhraseStage/usePhraseStage';
import type { WordLevel } from '../DictionaryPage/city/plan';
import type { DictionaryItem } from './useDictionaryItemsSession';
import { useWall } from './useWall';
import { barTexts, letterSize } from './wall.logic';
import styles from './DictionaryItemsPage.module.css';

interface Props {
  items: readonly DictionaryItem[];
  /** Rows of the wall; the ones without an item are still loading. */
  total: number;
  levels: ReadonlyMap<number, WordLevel>;
  /** 0: English faces the visitor, 1: the translations. */
  side: 0 | 1;
  picked: number | null;
  onPick: (id: number | null) => void;
  /** The visitor is close to the last loaded word. */
  onNearEnd: () => void;
}

/** Rows left before the end of the loaded words when the next page is asked for. */
const AHEAD = 12;
/** The bars come in one after another only at first: the ones met while scrolling already stand in place. */
const ENTRANCE_MS = 1700;

/** Every word is a four-sided bar with English on one side and the meaning on the next one (Spec 200). */
export function WordWall({ items, total, levels, side, picked, onPick, onNearEnd }: Props) {
  const intl = useIntl();
  const { wall, view } = useWall(total);
  const { bar, pitch, room, first, last } = view;
  const [entering, setEntering] = useState(true);
  const shownSide = useRef(side);
  // Only turning the whole wall runs through it as a wave; a single bar answers at once.
  const wave = shownSide.current !== side;
  useEffect(() => { shownSide.current = side; });

  useEffect(() => {
    const timer = window.setTimeout(() => setEntering(false), ENTRANCE_MS);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (items.length < total && last + AHEAD >= items.length) onNearEnd();
  }, [items.length, total, last, onNearEnd]);

  // The arrows can choose a word that is out of sight.
  const row = picked === null ? -1 : items.findIndex(({ id }) => id === picked);
  useEffect(() => {
    if (row < 0 || !wall.current) return;
    const height = window.innerHeight;
    const y = wall.current.getBoundingClientRect().top + row * pitch;
    if (y < height * 0.14 || y + pitch > height * 0.6) {
      window.scrollBy({ top: y - height * 0.36, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
    }
  }, [row, pitch, wall]);

  // The keyboard focus goes with the chosen word. A mouse press leaves no frame until Tab is used.
  useEffect(() => {
    const list = wall.current;
    if (picked === null || !list?.contains(document.activeElement)) return;
    list.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus({ preventScroll: true });
  }, [picked, wall]);
  const [byPointer, setByPointer] = useState(false);
  useEffect(() => {
    const tab = (event: KeyboardEvent) => { if (event.key === 'Tab') setByPointer(false); };
    window.addEventListener('keydown', tab);
    return () => window.removeEventListener('keydown', tab);
  }, []);

  const rows = useMemo(() => Array.from({ length: last - first }, (_, i) => first + i), [first, last]);

  return (
    <ul
      ref={wall}
      className={styles.wall}
      data-entering={entering}
      data-pointer={byPointer}
      onPointerDown={() => setByPointer(true)}
      aria-label={intl.formatMessage({ id: 'wall.words', defaultMessage: 'Words of the collection' })}
      style={{ height: total * pitch, '--bar': `${bar}px` } as React.CSSProperties}
    >
      {rows.map(index => {
        const item = items[index];
        const top = index * pitch;
        const delay = `${(index - first) * 45}ms`;
        if (!item) return <li key={`row-${index}`} className={styles.row} style={{ top }} data-blank="true" aria-hidden="true"><span className={styles.bar} /></li>;
        const { front, side: meaning } = barTexts(item.highlightedText, item.translatedText, item.definition, intl.locale);
        const open = item.id === picked;
        const turned = open ? 1 - side : side;
        const face = (text: string, english: boolean) => {
          const { size, rows: lines } = letterSize(text, bar, room);
          return (
            <span className={english ? styles.front : styles.side} data-lines={lines} lang={english ? 'en' : undefined} style={{ fontSize: Math.round(size * bar) }}>
              <span>{text}</span>
            </span>
          );
        };
        return (
          <li
            key={item.id}
            className={styles.row}
            data-level={levels.get(item.id)}
            data-open={open}
            aria-setsize={total}
            aria-posinset={index + 1}
            style={{ top, '--delay': delay } as React.CSSProperties}
          >
            <div className={styles.block}>
              <span className={styles.bar} data-turned={turned} data-wave={wave} aria-hidden="true">
                {face(front, true)}
                {face(meaning, false)}
                <span className={styles.under} />
                <span className={styles.back} />
                <span className={styles.capLeft} />
                <span className={styles.capRight} />
              </span>
              <button
                type="button"
                className={styles.press}
                aria-pressed={open}
                onClick={() => onPick(open ? null : item.id)}
              >
                <span className="sr-only" lang={turned ? undefined : 'en'}>{turned ? item.translatedText || item.definition || meaning : item.highlightedText}</span>
              </button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

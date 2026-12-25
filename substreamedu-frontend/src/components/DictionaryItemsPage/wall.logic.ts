import { carve } from '../PhraseStage/compose';

/** Height of one bar and the step from one bar to the next. The gap leaves room for a single bar to roll. */
export interface WallSize { readonly bar: number; readonly pitch: number }

export function wallSize(viewWidth: number, viewHeight: number): WallSize {
  const bar = Math.round(Math.min(112, Math.max(52, Math.min(viewHeight * 0.112, viewWidth * 0.13))));
  return { bar, pitch: Math.round(bar * 1.3) };
}

/** Rows drawn above and below the window, so a quick scroll does not meet an empty wall. */
const SPARE = 4;

/** Which rows are near the window. `top`: how far the window has moved down the wall. */
export function visibleRows(top: number, viewHeight: number, pitch: number, total: number): readonly [number, number] {
  const first = Math.min(total, Math.max(0, Math.floor(top / pitch) - SPARE));
  return [first, Math.max(first, Math.min(total, Math.ceil((top + viewHeight) / pitch) + SPARE))];
}

export interface BarTexts { readonly front: string; readonly side: string }

/** What is written on a bar: the whole phrase and the first meaning. The full meaning stands next to the wall. */
export function barTexts(word: string, translation: string, definition: string, language: string): BarTexts {
  const meaning = (translation || definition || '').trim();
  return {
    front: (word || '').trim().toUpperCase(),
    side: carve(meaning, language) || meaning || '—',
  };
}

/** Width of an average extra condensed capital, as a share of the letter size. */
const LETTER = 0.48;
/** Empty space at both ends of a bar, as a share of its height. */
const PADDING = 0.6;
/** Letter size as a share of the bar height. */
const FULL = 0.86;
const TWO_ROWS = 0.45;

/** Letter size (a share of the bar height) that lets the text fit, in one row or two. */
export function letterSize(text: string, bar: number, room: number): { readonly size: number; readonly rows: 1 | 2 } {
  const one = (room - PADDING * bar) / (Math.max(1, Array.from(text).length) * LETTER * bar);
  if (one >= FULL) return { size: FULL, rows: 1 };
  return one >= TWO_ROWS + 0.1 ? { size: one, rows: 1 } : { size: TWO_ROWS, rows: 2 };
}

export function shuffled<T>(items: readonly T[], random: () => number = Math.random): T[] {
  const deck = items.slice();
  for (let i = deck.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

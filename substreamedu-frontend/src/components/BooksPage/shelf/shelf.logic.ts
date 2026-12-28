import type { Book, CEFRLevel, ReadingProgress } from '../types/book.types';

export type ShelfFilter = 'ALL' | 'MY_BOOKS' | CEFRLevel;
export const SHELF_FILTERS: readonly ShelfFilter[] = ['ALL', 'MY_BOOKS', 'A1', 'A2', 'B1', 'B2', 'C1'];

/** The filter is kept in the address, so a level can be shared. */
export const filterOf = (value: string | null): ShelfFilter => SHELF_FILTERS.find(filter => filter === value) ?? 'ALL';

const searchable = (value: string) => value.normalize('NFD').toLowerCase()
  .replace(/[\p{M}'’]/gu, '').replace(/[-–—]/g, ' ');

export function chooseBooks(books: readonly Book[], filter: ShelfFilter, search: string): Book[] {
  const terms = searchable(search).trim().split(/\s+/);
  return books.filter(book => {
    if (filter === 'MY_BOOKS' ? !book.isCustom : filter !== 'ALL' && (book.isCustom || book.level !== filter)) return false;
    if (!terms[0]) return true;
    const text = searchable(`${book.title} ${book.author}`);
    return terms.every(term => text.includes(term));
  });
}

export const percentRead = (progress?: ReadingProgress) => Math.min(100, Math.max(0, Math.round(progress?.scrollPercentage ?? 0)));

/** Resume an unfinished book, or offer the first one still to read. */
export function firstChoice(books: readonly Book[], progress: Readonly<Record<string, ReadingProgress>>): string | null {
  const unfinished = books.filter(({ id }) => !progress[id]?.isCompleted);
  const read = unfinished.filter(({ id }) => percentRead(progress[id]) > 0)
    .sort((a, b) => progress[b.id].lastReadAt - progress[a.id].lastReadAt);
  return (read[0] ?? unfinished[0] ?? books[0])?.id ?? null;
}

/* Everything below is measured in heights of a book. */
export const COVER = 0.66;
const GAP = 0.016;
/** How wide the chosen book stands when it has turned its cover to the visitor. */
const OPEN = 0.76;
const EDGES = 0.14;
/** A letter of a label on the edge of the shelf, and the gap after a label. */
const LABEL_LETTER = 0.04;
const LABEL_GAP = 0.05;

/** A longer book is thicker: from a short story to a novel of 200 000 words. */
export function thickness(words: number): number {
  const size = Math.log10(Math.max(1000, Math.min(200000, words || 1000)) / 1000) / Math.log10(200);
  return 0.135 + size * 0.1;
}

export interface Place { readonly book: Book; readonly thick: number; readonly left: number }
export interface Label { readonly text: string; readonly left: number }
/**
 * The spines and cover share one continuous shelf. Measure in book heights, except
 * for the viewport, the 44px minimum hit area and the returned scroll position.
 */
export function layoutShelf(books: readonly Book[], chosen: string | null, viewport: number, tallest: number, labelOf: (book: Book) => string) {
  const natural = EDGES + OPEN + books.reduce((sum, book) => sum + thickness(book.totalWords) + GAP, 0);
  const height = Math.min(tallest, Math.max(248, viewport / natural));
  const labels: Label[] = [];
  let left = EDGES / 2;
  let center = 0;
  const places = books.map(book => {
    const thick = Math.max(44 / height, thickness(book.totalWords));
    const text = labelOf(book);
    const before = labels[labels.length - 1];
    if (before?.text !== text) {
      const free = before ? before.left + Array.from(before.text).length * LABEL_LETTER + LABEL_GAP : 0;
      labels.push({ text, left: Math.max(left, free) });
    }
    const place = { book, thick, left };
    if (book.id === chosen) center = left + thick + COVER / 2;
    left += thick + GAP + (book.id === chosen ? OPEN : 0);
    return place;
  });
  const length = (left + EDGES / 2) * height;
  const width = Math.max(viewport, length);
  const offset = Math.max(0, Math.min(width - viewport, center * height - viewport / 2));
  const inset = Math.max(0, viewport - length) / 2;
  return { places, labels, height, width, offset, inset };
}

/** The same book always has the same colors. */
export function shadeOf({ id }: Book): number {
  const known = SHADES[id];
  if (known !== undefined) return known;
  return Array.from(id).reduce((sum, letter) => (sum * 31 + (letter.codePointAt(0) ?? 0)) % 9973, 7) % 5;
}
const SHADES: Readonly<Record<string, number>> = {
  'curated-the-little-prince': 0,
  'curated-aesops-fables': 1,
  'curated-alices-adventures': 2,
  'curated-tom-sawyer': 3,
  'curated-sherlock-holmes': 4,
  'curated-time-machine': 1,
  'curated-great-gatsby': 0,
  'curated-dorian-gray': 2,
  'curated-dracula': 4,
  'curated-frankenstein': 3,
};

/** The largest letters, in widths of the cover, that keep every word of the title whole and the title in four lines. */
export function coverLetters(title: string): number {
  const longest = Math.max(1, ...title.split(/\s+/).map(word => Array.from(word).length));
  const all = Array.from(title).length;
  return Math.min(0.27, 0.84 / (longest * 0.45), 0.84 / (Math.ceil(all / 3.2) * 0.45));
}

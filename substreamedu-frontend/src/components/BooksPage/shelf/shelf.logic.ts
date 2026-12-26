import type { Book, CEFRLevel, ReadingProgress } from '../types/book.types';

export type ShelfFilter = 'ALL' | 'MY_BOOKS' | CEFRLevel;
export const SHELF_FILTERS: readonly ShelfFilter[] = ['ALL', 'MY_BOOKS', 'A1', 'A2', 'B1', 'B2', 'C1'];

/** The filter is kept in the address, so a level can be shared. */
export const filterOf = (value: string | null): ShelfFilter => SHELF_FILTERS.find(filter => filter === value) ?? 'ALL';

export function chooseBooks(books: readonly Book[], filter: ShelfFilter, search: string): Book[] {
  const query = search.trim().toLowerCase();
  return books.filter(book => {
    if (filter === 'MY_BOOKS' ? !book.isCustom : filter !== 'ALL' && (book.isCustom || book.level !== filter)) return false;
    return !query || book.title.toLowerCase().includes(query) || book.author.toLowerCase().includes(query);
  });
}

export const percentRead = (progress?: ReadingProgress) => Math.min(100, Math.max(0, Math.round(progress?.scrollPercentage ?? 0)));

/** The book that was read last, otherwise the first one. */
export function firstChoice(books: readonly Book[], progress: Readonly<Record<string, ReadingProgress>>): string | null {
  const read = books.filter(({ id }) => percentRead(progress[id]) > 0)
    .sort((a, b) => (progress[b.id].lastReadAt ?? 0) - (progress[a.id].lastReadAt ?? 0));
  return (read[0] ?? books[0])?.id ?? null;
}

/* Everything below is measured in heights of a book. */
export const COVER = 0.66;
const GAP = 0.014;
/** How wide the chosen book stands when it has turned its cover to the visitor. */
const OPEN = 0.76;
const EDGES = 0.14;
/** A letter of a label on the edge of the shelf, and the gap after a label. */
const LABEL_LETTER = 0.044;
const LABEL_GAP = 0.05;

/** A longer book is thicker: from a short story to a novel of 200 000 words. */
export function thickness(words: number): number {
  const size = Math.log10(Math.max(1000, Math.min(200000, words || 1000)) / 1000) / Math.log10(200);
  return 0.135 + size * 0.1;
}

export interface Place { readonly book: Book; readonly thick: number; readonly left: number }
export interface Label { readonly text: string; readonly left: number }
export interface ShelfRow { readonly places: readonly Place[]; readonly labels: readonly Label[] }
export interface Shelves { readonly rows: readonly ShelfRow[]; /** The height of a book in pixels. */ readonly height: number }

const widthOf = (books: readonly Book[]) => EDGES + OPEN + books.reduce((sum, { totalWords }) => sum + thickness(totalWords) + GAP, 0);

function split(books: readonly Book[], capacity: number): Book[][] {
  const rows: Book[][] = [[]];
  books.forEach(book => {
    const row = rows[rows.length - 1];
    if (row.length && widthOf([...row, book]) > capacity) rows.push([book]);
    else row.push(book);
  });
  return rows;
}

/**
 * One shelf while its books are large enough to read their spines, more shelves otherwise.
 * `labelOf` names the group that a book belongs to: it is written on the edge of the shelf.
 */
export function shelvesOf(books: readonly Book[], chosen: string | null, width: number, tallest: number, smallest: number, labelOf: (book: Book) => string): Shelves {
  const one = width / widthOf(books);
  const single = one >= smallest || !width;
  const rows = single ? [books] : split(books, width / smallest);
  const height = Math.min(tallest, width ? Math.min(...rows.map(row => width / widthOf(row))) : tallest);
  return {
    height,
    rows: rows.map(row => {
      let left = EDGES / 2;
      const labels: Label[] = [];
      const places = row.map(book => {
        const thick = thickness(book.totalWords);
        const text = labelOf(book);
        const before = labels[labels.length - 1];
        // The name of a small group can be longer than its books are thick: the next one makes room for it.
        const free = before ? before.left + Array.from(before.text).length * LABEL_LETTER + LABEL_GAP : 0;
        if (before?.text !== text) labels.push({ text, left: Math.max(left, free) });
        const place = { book, thick, left };
        left += thick + GAP + (book.id === chosen ? OPEN : 0);
        return place;
      });
      return { places, labels };
    }),
  };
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

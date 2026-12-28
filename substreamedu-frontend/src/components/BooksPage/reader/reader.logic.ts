import type { PageRoom, PaginatedBook } from '../utils/paginateBook';

export interface BookSize {
  /** Of the open book, or of its only page. */
  readonly width: number;
  readonly height: number;
  readonly single: boolean;
}

/** Below this width of the window one page is shown at a time: PageFlip turns to it by its own width. */
const ONE_PAGE = 600;
/** The boards and the pages of the other half stand out on both sides. */
const SIDES = 200;
/** The header of the site, the tools of the reader and the buttons under the book. */
const AROUND = 240;

const between = (least: number, value: number, most: number) => Math.round(Math.max(least, Math.min(most, value)));

/** The book fills the window, but a line never gets too long to read. */
export function bookSize(width: number, height: number): BookSize {
  if (width < ONE_PAGE) return { width: between(260, width - 56, 519), height: between(340, height - 292, 700), single: true };
  const high = between(420, height - AROUND, 760);
  return { width: between(521, Math.min(width - (width < 1100 ? 150 : SIDES), high * 1.62), 1180), height: high, single: false };
}

/** What a page holds beside its margins, running title and number (BookReader.module.css). */
export function pageRoom({ width, height, single }: BookSize, fontSize: number): PageRoom {
  const page = single ? width : width / 2;
  const text = page - 2 * MARGIN.side(page);
  return { perLine: Math.floor(text / (fontSize * 0.48)), lines: Math.floor((height - MARGIN.vertical) / (fontSize * LINE)) };
}
export const LINE = 1.6;
export const MARGIN = { side: (page: number) => Math.max(20, page * 0.085), vertical: 104 };

/** The page of a chapter in a book that may have been divided in another way when it was read. */
export function anchorPage({ pages, chapterStartPageIndices }: PaginatedBook, chapter: number, page: number, of?: number): number {
  const start = chapterStartPageIndices[chapter] ?? 1;
  const first = pages[start];
  const count = first?.kind === 'chapter-page' ? first.chapterPageCount : 1;
  const wanted = of && of !== count ? Math.floor((page - 1) / of * count) : page - 1;
  return start + Math.max(0, Math.min(count - 1, wanted));
}

/** More chapters than this cannot be marked on the edge of the pages. */
export const MOST_TABS = 9;

export interface ReadingPosition {
  chapter: number;
  page: number;
  pages?: number;
  percent: number;
}

export const COVER_POSITION: ReadingPosition = { chapter: 0, page: 1, percent: 0 };

/** Keep the bookmark when opening or repaginating a spread. Only a new page moves it.
 * Each chapter has equal weight. Reserve 0 for the cover and 100 for explicit completion. */
export function readingPosition(previous: ReadingPosition, chapters: number, chapter: number, page: number, pages?: number): ReadingPosition {
  const samePlace = previous.percent > 0 && previous.chapter === chapter &&
    (previous.page === page || (previous.pages !== undefined && pages !== undefined && previous.pages !== pages));
  const fraction = (page - 1) / Math.max(1, pages ?? 1);
  const percent = samePlace ? previous.percent : between(1, (chapter + fraction) * 100 / chapters, 99);
  return { chapter, page, pages, percent };
}

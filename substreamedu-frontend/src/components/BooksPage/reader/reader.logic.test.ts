import { CURATED_BOOKS } from '../data/curatedBooks';
import { paginateBook } from '../utils/paginateBook';
import { anchorPage, bookSize, COVER_POSITION, pageRoom, readingPosition } from './reader.logic';

describe('the reader', () => {
  it.each([[1440, 744], [1920, 1080], [768, 1024], [390, 844], [360, 640]])('keeps the book inside a window of %i by %i', (width, height) => {
    const size = bookSize(width, height);
    expect(size.width).toBeLessThan(width);
    expect(size.height).toBeLessThan(height);
    expect(size.single).toBe(width < 600);
    expect(pageRoom(size, 26).lines).toBeGreaterThan(4);
  });

  it('tracks pages inside a chapter and does not change the percentage on reflow', () => {
    const middle = readingPosition(COVER_POSITION, 3, 1, 3, 4);
    expect(middle.percent).toBe(50);
    const resized = readingPosition(middle, 3, 1, 4, 7);
    expect(resized.percent).toBe(50);
    expect(readingPosition(resized, 3, 1, 5, 7).percent).toBeGreaterThan(50);
    expect(readingPosition(COVER_POSITION, 1, 0, 1, 50).percent).toBe(1);
    expect(readingPosition(COVER_POSITION, 1, 0, 1000, 1000).percent).toBe(99);
  });

  it('finds the same place in a book that was divided in another way', () => {
    const book = CURATED_BOOKS[0];
    const wide = paginateBook(book, 14, { perLine: 60, lines: 20 });
    const narrow = paginateBook(book, 26, { perLine: 30, lines: 10 });
    const start = narrow.chapterStartPageIndices[1];
    const pages = narrow.chapterStartPageIndices[2] - start;
    expect(anchorPage(narrow, 1, 3, pages)).toBe(start + 2);
    expect(anchorPage(wide, 1, pages, pages)).toBe(wide.chapterStartPageIndices[2] - 1);
    expect(anchorPage(narrow, 1, 99)).toBe(narrow.chapterStartPageIndices[2] - 1);
  });
});

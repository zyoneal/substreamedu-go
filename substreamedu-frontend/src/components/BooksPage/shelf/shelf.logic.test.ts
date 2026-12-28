import { CURATED_BOOKS } from '../data/curatedBooks';
import { chooseBooks, coverLetters, filterOf, firstChoice, percentRead, shadeOf, layoutShelf, thickness } from './shelf.logic';

const own = { ...CURATED_BOOKS[0], id: 'own', title: 'Own', isCustom: true };
const progress = (scrollPercentage: number, lastReadAt = 1) => ({ bookId: 'x', currentChapterId: 'c', scrollPercentage, lastReadAt, isCompleted: false });

describe('the shelf', () => {
  it('knows only its own filters', () => {
    expect(filterOf('B2')).toBe('B2');
    expect(filterOf('Z9')).toBe('ALL');
    expect(filterOf(null)).toBe('ALL');
  });

  it('keeps books of the visitor apart from the levels', () => {
    const books = [own, ...CURATED_BOOKS];
    expect(chooseBooks(books, 'MY_BOOKS', '')).toEqual([own]);
    expect(chooseBooks(books, own.level, '').some(({ isCustom }) => isCustom)).toBe(false);
    expect(chooseBooks(books, 'ALL', '  STOKER ')).toHaveLength(1);
  });

  it('starts with the book that was read last', () => {
    const [first, second, third] = CURATED_BOOKS;
    expect(firstChoice(CURATED_BOOKS, {})).toBe(first.id);
    expect(firstChoice(CURATED_BOOKS, { [second.id]: progress(20, 5), [third.id]: progress(10, 9) })).toBe(third.id);
    expect(firstChoice([], {})).toBeNull();
    expect(percentRead(progress(140))).toBe(100);
  });

  it('makes a longer book thicker, within bounds', () => {
    expect(thickness(100000)).toBeGreaterThan(thickness(2000));
    expect(thickness(NaN)).toBe(thickness(0));
    expect(thickness(9e9)).toBe(thickness(200000));
  });

  it('matches typographic variants and multi-word searches across title and author', () => {
    expect(chooseBooks(CURATED_BOOKS, 'ALL', 'alice’s adventures')).toHaveLength(1);
    expect(chooseBooks(CURATED_BOOKS, 'ALL', '  Exupery   prince ')).toEqual([CURATED_BOOKS[0]]);
    expect(chooseBooks(CURATED_BOOKS, 'B1', 'prince')).toEqual([]);
  });

  it('prefers a book still in progress to a more recently finished book', () => {
    const [first,second,third] = CURATED_BOOKS;
    const finished = { ...progress(100, 20), isCompleted: true };
    expect(firstChoice(CURATED_BOOKS, { [second.id]: finished, [third.id]: progress(24, 9) })).toBe(third.id);
    expect(firstChoice(CURATED_BOOKS, { [second.id]: finished })).toBe(first.id);
  });

  it('keeps the full shelf on wide screens and preserves tappable spines on a single strip on phones', () => {
    const label = ({ level }: { level: string }) => level;
    const wide = layoutShelf(CURATED_BOOKS, CURATED_BOOKS[0].id, 1000, 420, label);
    expect(wide.width).toBeCloseTo(1000);
    for (const chosen of CURATED_BOOKS) {
      const narrow = layoutShelf(CURATED_BOOKS, chosen.id, 390, 260, label);
      expect(narrow.width).toBeGreaterThan(390);
      expect(narrow.places).toHaveLength(CURATED_BOOKS.length);
      narrow.places.forEach(({ left, thick, book }) => {
        expect(thick * narrow.height).toBeGreaterThanOrEqual(44);
        expect((left + thick + (book === chosen ? 0.66 : 0)) * narrow.height).toBeLessThanOrEqual(narrow.width);
      });
      expect(narrow.offset).toBeGreaterThanOrEqual(0);
      expect(narrow.offset).toBeLessThanOrEqual(narrow.width - 390);
    }
  });

  it('never lays the name of a group over the next one', () => {
    const name = (book: { isCustom?: boolean; level: string }) => (book.isCustom ? 'Мої книги' : book.level);
    const { labels } = layoutShelf([own, ...CURATED_BOOKS], CURATED_BOOKS[3].id, 1000, 420, name);
    expect(labels[0].text).toBe('Мої книги');
    labels.slice(1).forEach(({ left }, index) => {
      expect(left).toBeGreaterThan(labels[index].left + labels[index].text.length * 0.04);
    });
  });

  it('gives a book the same shade every time and letters that fit', () => {
    expect(shadeOf(own)).toBe(shadeOf({ ...own }));
    expect(coverLetters('Up')).toBeGreaterThan(coverLetters('Incomprehensibilities'));
  });
});

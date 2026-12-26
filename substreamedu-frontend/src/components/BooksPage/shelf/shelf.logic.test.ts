import { CURATED_BOOKS } from '../data/curatedBooks';
import { chooseBooks, coverLetters, filterOf, firstChoice, percentRead, shadeOf, shelvesOf, thickness } from './shelf.logic';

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

  it('takes more shelves in a narrow window, and every book stands inside', () => {
    const label = ({ level }: { level: string }) => level;
    const wide = shelvesOf(CURATED_BOOKS, CURATED_BOOKS[0].id, 1000, 420, 190, label);
    expect(wide.rows).toHaveLength(1);
    const narrow = shelvesOf(CURATED_BOOKS, CURATED_BOOKS[0].id, 390, 420, 190, label);
    expect(narrow.rows.length).toBeGreaterThan(1);
    expect(narrow.rows.flatMap(({ places }) => places)).toHaveLength(CURATED_BOOKS.length);
    narrow.rows.forEach(({ places }) => {
      const last = places[places.length - 1];
      expect((last.left + last.thick) * narrow.height).toBeLessThanOrEqual(390);
    });
  });

  it('gives a book the same shade every time and letters that fit', () => {
    expect(shadeOf(own)).toBe(shadeOf({ ...own }));
    expect(coverLetters('Up')).toBeGreaterThan(coverLetters('Incomprehensibilities'));
  });
});

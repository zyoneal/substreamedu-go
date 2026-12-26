import { CURATED_BOOKS } from '../data/curatedBooks';
import { paginateBook } from './paginateBook';

describe('paginateBook', () => {
    const littlePrince = CURATED_BOOKS[0];

    it('creates a front cover, balanced chapter pages, and a back cover', () => {
        const result = paginateBook(littlePrince, 18);

        expect(result.pages[0].kind).toBe('cover');
        expect(result.pages[result.pages.length - 1].kind).toBe('back-cover');
        expect(result.chapterStartPageIndices).toHaveLength(littlePrince.chapters.length);
        expect(result.readingPageCount).toBeGreaterThanOrEqual(littlePrince.chapters.length);

        const ch1StartIdx = result.chapterStartPageIndices[0];
        const ch1Page = result.pages[ch1StartIdx];
        expect(ch1Page.kind).toBe('chapter-page');
        if (ch1Page.kind === 'chapter-page') {
            expect(ch1Page.isChapterStart).toBe(true);
            expect(ch1Page.chapter.title).toContain('Chapter 1');
            expect(ch1Page.paragraphs.join(' ')).toContain('aeroplane');
            expect(ch1Page.paragraphs.join(' ')).toContain('Sahara');
        }
    });

    it('produces more pages when fontSize increases and fewer when fontSize decreases', () => {
        const small = paginateBook(littlePrince, 14);
        const large = paginateBook(littlePrince, 24);

        expect(large.readingPageCount).toBeGreaterThan(small.readingPageCount);
    });

    it('fills a measured page and loses no word', () => {
        const words = (text: string) => text.split(/\s+/).filter(Boolean);
        CURATED_BOOKS.forEach(book => {
            const read = paginateBook(book, 18, { perLine: 24, lines: 9 }).pages.flatMap(page => (page.kind === 'chapter-page' ? page.paragraphs : []));
            expect(words(read.join(' '))).toEqual(book.chapters.flatMap(chapter => words(chapter.content)));
        });
        const { pages } = paginateBook(littlePrince, 18, { perLine: 38, lines: 14 });
        pages.forEach(page => {
            if (page.kind !== 'chapter-page') return;
            const lines = page.paragraphs.reduce((sum, text) => sum + Math.ceil(text.length / 35), 0);
            expect(lines).toBeLessThanOrEqual(page.isChapterStart ? 10 : 14);
        });
    });

    it('divides a text without full stops between its words', () => {
        const book = { ...littlePrince, chapters: [{ ...littlePrince.chapters[0], content: 'word '.repeat(800) }] };
        const { pages } = paginateBook(book, 18, { perLine: 38, lines: 14 });
        const read = pages.flatMap(page => (page.kind === 'chapter-page' ? page.paragraphs : []));
        expect(Math.max(...read.map(text => text.length))).toBeLessThanOrEqual(35 * 14);
        expect(read.join(' ').split(' ')).toHaveLength(800);
    });
});

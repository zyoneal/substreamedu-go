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
});

import { Book, Chapter } from '../types/book.types';

export interface BookCoverPageItem {
    kind: 'cover';
    pageIndex: number;
}

export interface BookChapterPageItem {
    kind: 'chapter-page';
    pageIndex: number;
    chapterIndex: number;
    chapter: Chapter;
    paragraphs: string[];
    isChapterStart: boolean;
    chapterPageNumber: number;
    chapterPageCount: number;
    displayPageNumber: number;
}

export interface BookBackCoverPageItem {
    kind: 'back-cover';
    pageIndex: number;
}

export type BookPageItem =
    | BookCoverPageItem
    | BookChapterPageItem
    | BookBackCoverPageItem;

export interface PaginatedBook {
    pages: BookPageItem[];
    /** Maps chapterIndex -> 0-based pageIndex in `pages` where that chapter begins. */
    chapterStartPageIndices: number[];
    /** Total number of interior reading pages (excluding front & back cover). */
    readingPageCount: number;
}

/**
 * Splits an overly long paragraph into sentence-sized chunks so no single page
 * overflows dramatically on uploaded EPUB/TXT books or large font sizes.
 */
function splitLongParagraph(paragraph: string, maxChars: number): string[] {
    if (paragraph.length <= maxChars) {
        return [paragraph];
    }

    const sentences = (paragraph.match(/\S.*?[.!?…]["”'»)]*(?=\s|$)|\S.*$/g) || [paragraph])
        // A sentence longer than a page (a text without full stops) is divided between its words.
        .flatMap((sentence) => (sentence.length <= maxChars ? [sentence] : sentence.match(/\S+/g) || [sentence]));
    const chunks: string[] = [];
    let current = '';

    for (const rawSentence of sentences) {
        const sentence = rawSentence.trim();
        if (!sentence) continue;

        if (!current) {
            current = sentence;
        } else if (current.length + 1 + sentence.length <= maxChars) {
            current = `${current} ${sentence}`;
        } else {
            chunks.push(current);
            current = sentence;
        }
    }

    if (current) {
        chunks.push(current);
    }

    return chunks.length > 0 ? chunks : [paragraph];
}

/** How many letters a line of a page holds and how many lines a page has. */
export interface PageRoom {
    readonly perLine: number;
    readonly lines: number;
}

/** The end of a line is lost to the word that did not fit. */
const LOST_LETTERS = 3;
/** The gap after a paragraph and the title of a chapter, in lines. */
const GAP = 0.45;
const TITLE = 3.4;

/**
 * Deterministically paginates a Book into:
 *  - Page 0: Front cover
 *  - Pages 1..N: Balanced chapter reading pages scaled to `fontSize`
 *  - Page N+1: Editorial back cover / colophon
 */
export function paginateBook(book: Book, fontSize: number, room?: PageRoom): PaginatedBook {
    const safeFontSize = Math.min(26, Math.max(14, fontSize || 16));
    // Higher font sizes fit fewer characters per page; baseline 16px targets ~560 chars/page
    const scale = Math.pow(16 / safeFontSize, 1.35);
    // A measured page is counted in lines, any other one in characters.
    const letters = room ? Math.max(8, room.perLine - LOST_LETTERS) : 1;
    const continuationBudget = room ? Math.max(3, room.lines) : Math.max(240, Math.round(560 * scale));
    const chapterStartBudget = room ? Math.max(2, room.lines - TITLE) : Math.max(200, Math.round(450 * scale));
    const paragraphOverhead = room ? GAP : 52;
    const costOf = (text: string) => (room ? Math.ceil(text.length / letters) : text.length);

    const pages: BookPageItem[] = [{ kind: 'cover', pageIndex: 0 }];
    const chapterStartPageIndices: number[] = [];
    let displayPageNumber = 1;

    book.chapters.forEach((chapter, chapterIndex) => {
        chapterStartPageIndices.push(pages.length);

        const rawParagraphs = chapter.content
            .split(/\n+/)
            .map((p) => p.trim())
            .filter((p) => p.length > 0);

        const normalizedParagraphs: string[] = [];
        for (const para of rawParagraphs) {
            const chunks = splitLongParagraph(para, Math.floor(room ? chapterStartBudget : continuationBudget) * letters);
            normalizedParagraphs.push(...chunks);
        }

        if (normalizedParagraphs.length === 0) {
            normalizedParagraphs.push('');
        }

        const chapterBuckets: string[][] = [];
        let bucket: string[] = [];
        let used = 0;

        const queue = [...normalizedParagraphs];
        while (queue.length > 0) {
            let para = queue.shift() ?? '';
            const budget = chapterBuckets.length === 0 ? chapterStartBudget : continuationBudget;
            const paraCost = costOf(para) + (bucket.length > 0 ? paragraphOverhead : 0);

            if (room && bucket.length > 0 && used + paraCost > budget) {
                // Like in a printed book: a long paragraph begins on this page and goes on on the next one.
                const free = Math.floor(budget - used - paragraphOverhead);
                const [start, ...rest] = free >= 2 ? splitLongParagraph(para, free * letters) : [para];
                if (rest.length > 0 && costOf(start) <= free) {
                    bucket.push(start);
                    para = rest.join(' ');
                }
            }

            if (bucket.length > 0 && used + paraCost > budget) {
                chapterBuckets.push(bucket);
                bucket = [para];
                used = costOf(para);
            } else {
                bucket.push(para);
                used += paraCost;
            }
        }

        if (bucket.length > 0) {
            chapterBuckets.push(bucket);
        }

        // Prevent a tiny orphan trailing page when the last bucket fits cleanly on the prior page
        if (!room && chapterBuckets.length >= 2) {
            const lastBucket = chapterBuckets[chapterBuckets.length - 1];
            const prevBucket = chapterBuckets[chapterBuckets.length - 2];
            const lastChars = lastBucket.reduce((sum, p) => sum + p.length, 0);
            const prevChars = prevBucket.reduce((sum, p) => sum + p.length, 0);
            const prevBudget =
                chapterBuckets.length - 2 === 0 ? chapterStartBudget : continuationBudget;
            if (
                lastChars < Math.round(continuationBudget * 0.2) &&
                prevChars + lastChars <= Math.round(prevBudget * 1.05)
            ) {
                prevBucket.push(...lastBucket);
                chapterBuckets.pop();
            }
        }

        const chapterPageCount = chapterBuckets.length;
        chapterBuckets.forEach((paragraphs, idx) => {
            pages.push({
                kind: 'chapter-page',
                pageIndex: pages.length,
                chapterIndex,
                chapter,
                paragraphs,
                isChapterStart: idx === 0,
                chapterPageNumber: idx + 1,
                chapterPageCount,
                displayPageNumber,
            });
            displayPageNumber += 1;
        });
    });

    pages.push({
        kind: 'back-cover',
        pageIndex: pages.length,
    });

    return {
        pages,
        chapterStartPageIndices,
        readingPageCount: Math.max(0, pages.length - 2),
    };
}

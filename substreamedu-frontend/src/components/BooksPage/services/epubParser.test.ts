import JSZip from 'jszip';
import { DAMAGED_EPUB } from './bookFile';
import { parseEpubFile } from './epubParser';

describe('parseEpubFile', () => {
    it('should extract title, author, and chapters from an in-memory epub archive', async () => {
        const zip = new JSZip();

        // 1. Add META-INF/container.xml
        zip.file(
            'META-INF/container.xml',
            `<?xml version="1.0"?>
            <container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
                <rootfiles>
                    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
                </rootfiles>
            </container>`
        );

        // 2. Add OEBPS/content.opf
        zip.file(
            'OEBPS/content.opf',
            `<?xml version="1.0" encoding="utf-8"?>
            <package xmlns="http://www.idpf.org/2007/opf" unique-identifier="BookID" version="2.0">
                <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
                    <dc:title>Test EPUB Book</dc:title>
                    <dc:creator>Arthur Conan Mock</dc:creator>
                </metadata>
                <manifest>
                    <item id="ch1" href="chapter1.xhtml" media-type="application/xhtml+xml"/>
                </manifest>
                <spine>
                    <itemref idref="ch1"/>
                </spine>
            </package>`
        );

        // 3. Add OEBPS/chapter1.xhtml with > 20 words
        zip.file(
            'OEBPS/chapter1.xhtml',
            `<!DOCTYPE html>
            <html>
                <head><title>Chapter 1: The Detective</title></head>
                <body>
                    <h1>Chapter 1: The Detective</h1>
                    <p>Sherlock examined the footprint in the mud with his magnifying glass. It belonged to an agile visitor who had stepped lightly across the garden terrace during the storm yesterday evening.</p>
                </body>
            </html>`
        );

        const blob = await zip.generateAsync({ type: 'blob' });
        const book = await parseEpubFile(blob, 'test_book.epub');

        expect(book.title).toBe('Test EPUB Book');
        expect(book.author).toBe('Arthur Conan Mock');
        expect(book.isCustom).toBe(true);
        expect(book.chapters.length).toBe(1);
        expect(book.chapters[0].title).toBe('Chapter 1: The Detective');
        expect(book.chapters[0].content).toContain('Sherlock examined the footprint');
    });

    it('should throw an error for invalid zip or missing container.xml', async () => {
        const zip = new JSZip();
        zip.file('dummy.txt', 'hello world');
        const blob = await zip.generateAsync({ type: 'blob' });

        await expect(parseEpubFile(blob, 'invalid.epub')).rejects.toThrow('META-INF/container.xml not found');
    });

    const HEAD = '<html><head><title>c</title></head><body>';
    const WORDS = 'The lantern stood in the window all night long and nobody in the quiet house wanted to put it out before the morning came.';
    const chaptersOf = async (...pages: string[]) => {
        const zip = new JSZip();
        zip.file('META-INF/container.xml', '<container><rootfiles><rootfile full-path="book.opf"/></rootfiles></container>');
        zip.file('book.opf', `<package><metadata><title>Lantern</title></metadata>
            <manifest>${pages.map((_, i) => `<item id="c${i}" href="c${i}.xhtml"/>`).join('')}</manifest>
            <spine>${pages.map((_, i) => `<itemref idref="c${i}"/>`).join('')}</spine></package>`);
        pages.forEach((page, i) => zip.file(`c${i}.xhtml`, `${HEAD}${page}</body></html>`));
        return (await parseEpubFile(await zip.generateAsync({ type: 'blob' }), 'lantern.epub')).chapters;
    };

    it('names a chapter by its heading, not by the title of the file, and does not print the name twice', async () => {
        const chapters = await chaptersOf(
            `<h1>Lantern<br/>part 1</h1><p>${WORDS}</p>`,
            `<header><h2>Lantern part 2</h2></header><p>${WORDS}</p>`,
            `<h1><img src="x.png"/></h1><p>${WORDS}</p>`,
        );
        expect(chapters.map(({ title }) => title)).toEqual(['Lantern part 1', 'Lantern part 2', 'c']);
        expect(chapters.map(({ content }) => content)).toEqual([WORDS, WORDS, WORDS]);
    });

    it('takes every text once, whatever it is wrapped in', async () => {
        const [{ content }] = await chaptersOf(`
            <div><div>${WORDS}</div></div>
            <blockquote><p>A quote.</p></blockquote>
            <ul><li><p>An item.</p></li><li>Outer<ul><li>inner</li></ul></li></ul>
            <div>Before <em>the</em> paragraph<p>One line<br/>another
                line</p>after it</div>`);
        expect(content.split('\n\n')).toEqual([WORDS, 'A quote.', 'An item.', 'Outer', 'inner', 'Before the paragraph', 'One line another line', 'after it']);
    });

    it('says in its own words that a file is damaged', async () => {
        await expect(parseEpubFile(new Blob(['not a zip']), 'broken.epub')).rejects.toThrow(DAMAGED_EPUB);
        const zip = new JSZip();
        zip.file('META-INF/container.xml', '<container><rootfiles><rootfile full-path="none.opf"/></rootfiles></container>');
        await expect(parseEpubFile(await zip.generateAsync({ type: 'blob' }), 'broken.epub')).rejects.toThrow(DAMAGED_EPUB);
    });
});

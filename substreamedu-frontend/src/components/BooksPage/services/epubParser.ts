import JSZip from 'jszip';
import { Book, Chapter } from '../types/book.types';
import { BookFileError, DAMAGED_EPUB } from './bookFile';

function resolvePath(base: string, relative: string): string {
    const stack = base.split('/').filter(Boolean);
    stack.pop(); // Remove the filename to get directory
    const parts = relative.split('/');

    for (const part of parts) {
        if (part === '.' || part === '') continue;
        if (part === '..') {
            stack.pop();
        } else {
            stack.push(part);
        }
    }
    return stack.join('/');
}

const BLOCKS = new Set(['address', 'article', 'aside', 'blockquote', 'body', 'dd', 'div', 'dl', 'dt', 'figcaption', 'figure', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
    'hr', 'li', 'main', 'ol', 'p', 'pre', 'section', 'table', 'tbody', 'td', 'tfoot', 'th', 'thead', 'tr', 'ul']);

/** Paragraphs of a page. Every piece of text belongs to its nearest block only, so nothing is taken twice or lost. */
function paragraphsOf(root: Element): string[] {
    const paragraphs: string[] = [];
    let line = '';
    const endLine = () => {
        const text = line.replace(/\s+/g, ' ').trim();
        if (text) paragraphs.push(text);
        line = '';
    };
    const walk = (node: Node) => {
        if (node.nodeType === Node.TEXT_NODE) line += node.textContent;
        if (node.nodeType !== Node.ELEMENT_NODE) return;
        const tag = (node as Element).tagName.toLowerCase();
        if (tag === 'br') line += ' ';
        const isBlock = BLOCKS.has(tag);
        if (isBlock) endLine();
        node.childNodes.forEach(walk);
        if (isBlock) endLine();
    };
    walk(root);
    endLine();
    return paragraphs;
}

function cleanHtmlToText(html: string): { title: string; content: string } {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    doc.querySelectorAll('script, style, svg, nav').forEach(el => el.remove());

    // The heading the reader sees comes first: <title> often holds the name of the file or of the whole book.
    const heading = Array.from(doc.body.querySelectorAll('h1, h2, h3')).map(el => paragraphsOf(el).join(' ')).find(Boolean);
    const title = heading || doc.title.trim();

    doc.querySelectorAll('header, footer').forEach(el => el.remove());
    const paragraphs = paragraphsOf(doc.body);
    // The reader prints the title of a chapter over its text.
    if (paragraphs[0] === title) paragraphs.shift();

    return { title, content: paragraphs.join('\n\n') };
}

/** Reads a book; whatever is wrong with the file, the visitor gets words made for them. */
export async function parseEpubFile(file: File | Blob, filename: string): Promise<Book> {
    try {
        return await readEpub(file, filename);
    } catch (reason) {
        throw reason instanceof BookFileError ? reason : new BookFileError(DAMAGED_EPUB);
    }
}

async function readEpub(file: File | Blob, filename: string): Promise<Book> {
    const zip = await JSZip.loadAsync(file);

    // 1. Read META-INF/container.xml to find the rootfile (OPF)
    const containerFile = zip.file('META-INF/container.xml');
    if (!containerFile) {
        throw new BookFileError('Invalid EPUB: META-INF/container.xml not found.');
    }

    const containerXml = await containerFile.async('text');
    const parser = new DOMParser();
    const containerDoc = parser.parseFromString(containerXml, 'application/xml');
    const rootfileEl = containerDoc.querySelector('rootfile');
    const opfPath = rootfileEl?.getAttribute('full-path');

    if (!opfPath) {
        throw new BookFileError('Invalid EPUB: rootfile not specified in container.xml.');
    }

    // 2. Read OPF file
    const opfFile = zip.file(opfPath);
    if (!opfFile) {
        throw new BookFileError(DAMAGED_EPUB);
    }

    const opfXml = await opfFile.async('text');
    const opfDoc = parser.parseFromString(opfXml, 'application/xml');

    // Extract metadata
    const title = opfDoc.querySelector('title')?.textContent?.trim() ||
                  filename.replace(/\.[^/.]+$/, '').replace(/[_-]/g, ' ');
    const author = opfDoc.querySelector('creator')?.textContent?.trim() || 'Unknown Author';
    const description = opfDoc.querySelector('description')?.textContent?.trim() || '';

    // Extract manifest items: id -> href
    const manifestItems: Record<string, string> = {};
    const itemElements = opfDoc.querySelectorAll('manifest > item');
    itemElements.forEach(item => {
        const id = item.getAttribute('id');
        const href = item.getAttribute('href');
        if (id && href) {
            manifestItems[id] = href;
        }
    });

    // Extract spine items: ordered list of idref
    const spineElements = opfDoc.querySelectorAll('spine > itemref');
    const chapters: Chapter[] = [];
    let chapterIndex = 1;

    for (let i = 0; i < spineElements.length; i++) {
        const idref = spineElements[i].getAttribute('idref');
        if (!idref || !manifestItems[idref]) continue;

        const relativeHref = manifestItems[idref];
        const fullHref = resolvePath(opfPath, relativeHref);

        // Try getting file with full resolved path or fallback to finding by name
        let chapterFile = zip.file(fullHref);
        if (!chapterFile) {
            // Find by filename match if path discrepancy
            const justName = relativeHref.split('/').pop();
            const matchedFile = zip.file(new RegExp(`(^|/)${justName}$`))[0];
            if (matchedFile) chapterFile = matchedFile;
        }

        if (chapterFile) {
            const htmlContent = await chapterFile.async('text');
            const { title: extractedTitle, content } = cleanHtmlToText(htmlContent);

            const wordCount = content.split(/\s+/).filter(Boolean).length;
            // Filter out empty cover pages or short front-matter
            if (wordCount >= 20) {
                chapters.push({
                    id: `ch-${chapterIndex}`,
                    title: extractedTitle || `Chapter ${chapterIndex}`,
                    content,
                    wordCount
                });
                chapterIndex++;
            }
        }
    }

    // Fallback if no chapters found via spine
    if (chapters.length === 0) {
        // Collect all xhtml / html files
        const htmlFiles = zip.file(/\.(xhtml|html|htm)$/i);
        for (let i = 0; i < htmlFiles.length; i++) {
            const htmlFile = htmlFiles[i];
            const content = await htmlFile.async('text');
            const { title: extractedTitle, content: cleanedText } = cleanHtmlToText(content);
            const wordCount = cleanedText.split(/\s+/).filter(Boolean).length;
            if (wordCount >= 20) {
                chapters.push({
                    id: `ch-${i + 1}`,
                    title: extractedTitle || `Chapter ${i + 1}`,
                    content: cleanedText,
                    wordCount
                });
            }
        }
    }

    if (chapters.length === 0) {
        throw new BookFileError('Could not extract readable text content from EPUB.');
    }

    const totalWords = chapters.reduce((acc, ch) => acc + ch.wordCount, 0);
    const estimatedMinutes = Math.max(1, Math.round(totalWords / 180));

    return {
        id: `custom-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
        title,
        author,
        level: 'B1',
        description: description || `Uploaded EPUB book with ${chapters.length} chapter(s).`,
        coverGradient: 'linear-gradient(135deg, #18181b 0%, #09090b 100%)',
        accentColor: '#6366f1',
        totalWords,
        estimatedMinutes,
        isCustom: true,
        uploadedAt: new Date().toISOString(),
        chapters
    };
}

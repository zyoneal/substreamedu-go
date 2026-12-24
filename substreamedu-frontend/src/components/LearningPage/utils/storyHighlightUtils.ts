export interface SessionWord {
    word: string;
    translation: string;
    definition: string;
    context: string;
}

/**
 * Decodes HTML entities safely in browser environments and Node/SSR.
 */
export const decodeHtmlEntities = (str: string): string => {
    if (!str) return '';
    if (typeof document === 'undefined') {
        return str
            .replace(/&quot;/g, '"')
            .replace(/&amp;/g, '&')
            .replace(/&lt;/g, '<')
            .replace(/&gt;/g, '>');
    }
    const txt = document.createElement('textarea');
    txt.innerHTML = str;
    return txt.value;
};

const escapeHtml = (str: string): string =>
    str
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#x27;');

/**
 * Highlights vocabulary words present in the story text by wrapping them
 * in span elements with data-translation attributes for interactive tooltips.
 * Always HTML-escapes untrusted text and attribute values to prevent XSS (OWASP LLM05).
 */
export const highlightStoryText = (
    text: string | null,
    sessionWords: SessionWord[],
    dictionaryWordClass: string
): string => {
    if (!text) return '';
    if (sessionWords.length === 0) return escapeHtml(text);

    const sortedWords = [...sessionWords].sort((a, b) => b.word.length - a.word.length);

    const allMatches: Array<{
        start: number;
        end: number;
        translation: string;
        definition: string;
        originalText: string;
    }> = [];

    const lowerText = text.toLowerCase();

    for (const item of sortedWords) {
        const searchTerm = item.word.toLowerCase();
        let searchIndex = 0;

        while (searchIndex < text.length) {
            const foundIndex = lowerText.indexOf(searchTerm, searchIndex);
            if (foundIndex === -1) break;

            const isWordStart = foundIndex === 0 || !/[a-zA-Z0-9]/.test(text[foundIndex - 1]);
            const isWordEnd = foundIndex + searchTerm.length === text.length || !/[a-zA-Z0-9]/.test(text[foundIndex + searchTerm.length]);

            if (isWordStart && isWordEnd) {
                const overlap = allMatches.some(m =>
                    (foundIndex >= m.start && foundIndex < m.end) ||
                    (foundIndex + searchTerm.length > m.start && foundIndex + searchTerm.length <= m.end)
                );

                if (!overlap) {
                    allMatches.push({
                        start: foundIndex,
                        end: foundIndex + searchTerm.length,
                        translation: item.translation,
                        definition: item.definition,
                        originalText: text.slice(foundIndex, foundIndex + searchTerm.length)
                    });
                }
            }
            searchIndex = foundIndex + 1;
        }
    }

    allMatches.sort((a, b) => a.start - b.start);

    const safeClass = escapeHtml(dictionaryWordClass);
    let result = '';
    let cursor = 0;

    for (const match of allMatches) {
        result += escapeHtml(text.slice(cursor, match.start));
        const tooltipText = (match.translation && match.translation.trim()) ? match.translation : (match.definition || '');
        const escapedTooltip = escapeHtml(tooltipText);
        result += `<span class="${safeClass}" data-translation="${escapedTooltip}">${escapeHtml(match.originalText)}</span>`;
        cursor = match.end;
    }
    result += escapeHtml(text.slice(cursor));

    return result;
};

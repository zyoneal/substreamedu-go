import { buildDictionaryMatchIndex, DictionaryMatchIndex, findAllDictionaryMatches } from './englishMorphology';

export interface HighlightItem {
    readonly highlightedText?: string;
    readonly translatedText?: string;
    readonly definition?: string;
}

export function indexHighlights(items: readonly HighlightItem[]) {
    const translations = new Map<string, Set<string>>();
    for (const { highlightedText, translatedText, definition } of items) {
        const term = highlightedText?.trim().toLowerCase();
        if (!term) continue;
        const own = translations.get(term) ?? new Set<string>();
        const translation = translatedText?.trim() || definition?.trim();
        if (translation) own.add(translation);
        translations.set(term, own);
    }
    return buildDictionaryMatchIndex(Array.from(translations, ([term, meanings]) => ({
        term, translation: Array.from(meanings).join(', '),
    })));
}

export function orderedMatches(text: string, index: DictionaryMatchIndex) {
    return findAllDictionaryMatches(text, index).sort((a, b) => a.start - b.start);
}

function mergeBuckets<T extends { term: string }>(base: Map<string, T[]>, extra: Map<string, T[]>) {
    if (!extra.size) return base;
    const next = new Map(base);
    extra.forEach((entries, key) => {
        next.set(key, [...(base.get(key) ?? []), ...entries].sort((a, b) => b.term.length - a.term.length));
    });
    return next;
}

// Most saves append one new single word. Copy only affected buckets and drop cached misses.
// Phrases and additional meanings go through the full grouping and precedence rules.
function appendWord(base: DictionaryMatchIndex, item: HighlightItem): DictionaryMatchIndex | null {
    const term = item.highlightedText?.trim().toLowerCase();
    if (!term || !/^[a-z]+$/.test(term) || base.exactWordMap.has(term)) return null;
    const extra = indexHighlights([item]);
    const entry = extra.exactWordMap.get(term);
    if (!entry) return null;
    return {
        exactWordMap: new Map(base.exactWordMap).set(term, entry),
        lemmaWordMap: mergeBuckets(base.lemmaWordMap, extra.lemmaWordMap),
        singleWordBuckets: mergeBuckets(base.singleWordBuckets, extra.singleWordBuckets),
        oovSingleWordBuckets: mergeBuckets(base.oovSingleWordBuckets, extra.oovSingleWordBuckets),
        phraseBuckets: base.phraseBuckets,
        singleWordCache: new Map(),
    };
}

export const sameHighlight = (left: HighlightItem, right: HighlightItem) => left === right || (
    left.highlightedText === right.highlightedText && left.translatedText === right.translatedText
    && (left.definition ?? '') === (right.definition ?? '')
);

/** One selector per reader. Replacing a temporary word with the identical saved sense needs no repaint. */
export function createHighlightSelector() {
    let previous: readonly HighlightItem[] = [];
    let index: DictionaryMatchIndex | undefined;
    return (items: readonly HighlightItem[]) => {
        const samePrefix = index && items.length >= previous.length
            && previous.every((item, i) => sameHighlight(item, items[i]));
        if (index && samePrefix && items.length === previous.length) return index;
        const addition = index && samePrefix && items.length === previous.length + 1
            ? appendWord(index, items[previous.length]) : null;
        previous = items;
        index = addition ?? indexHighlights(items);
        return index;
    };
}

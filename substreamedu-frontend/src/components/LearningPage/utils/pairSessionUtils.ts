import type { DictionaryItem } from '../hooks/useFlashcardsSession';

const normalizeText = (value?: string | null): string =>
    (value || '').trim().toLowerCase();

const stripTokenPunctuation = (token: string): string =>
    token.replace(/^[.,!?;:"'()[\]{}—–-]+|[.,!?;:"'()[\]{}—–-]+$/g, '');

/**
 * Selects up to 2 cards from the current SRS queue for 2-word sentence composition.
 * Prefers pairing two cards with distinct target words (avoiding Recognition + Production
 * duplicates of the same lexeme). Falls back to 1 card when only 1 distinct word remains.
 */
export function selectCardPair(
    reviewWords: DictionaryItem[],
    currentIndex: number
): DictionaryItem[] {
    if (!reviewWords || reviewWords.length === 0) {
        return [];
    }

    const safeIndex = currentIndex >= 0 && currentIndex < reviewWords.length ? currentIndex : 0;
    const firstCard = reviewWords[safeIndex];
    if (!firstCard) {
        return [];
    }

    const firstWordKey = normalizeText(firstCard.highlightedText);

    // Search forward first so queue order stays natural, then wrap around if needed
    for (let offset = 1; offset < reviewWords.length; offset++) {
        const candidate = reviewWords[(safeIndex + offset) % reviewWords.length];
        if (!candidate || candidate.id === firstCard.id) continue;
        const candidateKey = normalizeText(candidate.highlightedText);
        if (!firstWordKey || candidateKey !== firstWordKey) {
            return [firstCard, candidate];
        }
    }

    return [firstCard];
}

/** Whether the token is the word itself or its regular inflection (-s, -ed, -ing, -ies). */
const isWordForm = (token: string, word: string): boolean => {
    if (token === word) return true;
    if (word.length < 3) return false;
    const hasStem = (stem: string, from = stem) => token.startsWith(from) && token.length - stem.length <= 4;
    return hasStem(word)
        || (word.length >= 4 && word.endsWith('e') && hasStem(word.slice(0, -1)))
        || (word.length >= 4 && word.endsWith('y') && hasStem(word.slice(0, -1), `${word.slice(0, -1)}i`));
};

/**
 * Fast client-side indicator for whether a target word/phrase appears in the user's draft.
 * Every word of a phrase may be inflected ("gives up" counts as "give up").
 * Note: This is purely a visual live indicator; AI remains authoritative for irregular inflections.
 */
export function detectTargetWordInSentence(sentence: string, targetWord?: string | null): boolean {
    const toWords = (value?: string | null) =>
        normalizeText(value).split(/\s+/).map(stripTokenPunctuation).filter(Boolean);
    const words = toWords(sentence);
    const target = toWords(targetWord);
    return target.length > 0
        && words.some((_, start) => target.every((word, i) => isWordForm(words[start + i] || '', word)));
}

/**
 * Formats card meaning cleanly as "definition (translation)" or whichever field is present.
 */
export function formatCardMeaning(
    card: Pick<DictionaryItem, 'definition' | 'translatedText'>
): string {
    const def = (card.definition || '').trim();
    const trans = (card.translatedText || '').trim();
    if (def && trans && def.toLowerCase() !== trans.toLowerCase()) {
        return `${def} (${trans})`;
    }
    return def || trans || '';
}

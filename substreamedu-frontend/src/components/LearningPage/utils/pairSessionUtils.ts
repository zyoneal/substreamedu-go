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

/**
 * Fast client-side indicator for whether a target word/phrase appears in the user's draft.
 * Supports multi-word phrase containment and common regular inflections (plurals, -ed, -ing, -ies).
 * Note: This is purely a visual live indicator; AI remains authoritative for irregular inflections.
 */
export function detectTargetWordInSentence(sentence: string, targetWord?: string | null): boolean {
    const normSentence = normalizeText(sentence);
    const normTarget = normalizeText(targetWord);
    if (!normSentence || !normTarget) {
        return false;
    }

    const targetParts = normTarget.split(/\s+/).filter(Boolean);
    if (targetParts.length > 1) {
        const collapsedSentence = normSentence.replace(/\s+/g, ' ');
        return collapsedSentence.includes(targetParts.join(' '));
    }

    const cleanTarget = stripTokenPunctuation(normTarget);
    if (!cleanTarget) {
        return false;
    }

    const tokens = normSentence.split(/\s+/);
    for (const rawTok of tokens) {
        const tok = stripTokenPunctuation(rawTok);
        if (!tok) continue;
        if (tok === cleanTarget) return true;

        if (cleanTarget.length >= 3) {
            if (tok.startsWith(cleanTarget) && tok.length - cleanTarget.length <= 4) {
                return true;
            }
            if (cleanTarget.endsWith('e') && cleanTarget.length >= 4) {
                const stem = cleanTarget.slice(0, -1);
                if (tok.startsWith(stem) && tok.length - stem.length <= 4) {
                    return true;
                }
            }
            if (cleanTarget.endsWith('y') && cleanTarget.length >= 4) {
                const stem = cleanTarget.slice(0, -1);
                if (tok.startsWith(`${stem}i`) && tok.length - stem.length <= 4) {
                    return true;
                }
            }
        }
    }

    return false;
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

import React from 'react';
import { cleanSubtitleText } from '../../../utils/subtitleCleaner';
import { getSrsTier, SrsTier } from '../../../utils/srsStatusUtils';
import {
    MatchResult,
    findPhraseMatch,
    findWordMatch,
    getCanonicalLemmas,
    indexCueCandidates,
} from '../../../utils/englishMorphology';
import { DictionaryItem } from '../types';
import styles from '../css/VideoPlayerPopover.module.css';

export type { MatchResult };
export { findPhraseMatch, findWordMatch };

/**
 * Formats raw subtitle text for display: strips ASS tags, collapses duplicate whitespace,
 * and ensures dialogue lines start with '- '.
 */
export const formatSubtitleForDisplay = (text: string): string => {
    if (!text) return '';

    // 1. Sanitize ASS/SSA tags, HTML markup, and convert \N into \n
    let formatted = cleanSubtitleText(text);

    // 2. Collapse non-dialogue newlines into a single space
    formatted = formatted.replace(/\n(?![ \t]*[-–—])/g, ' ');

    // 3. Ensure dialogue lines start on fresh lines with '- '
    formatted = formatted.replace(/([^\n])\s+[-–—]\s+/g, '$1\n- ');
    formatted = formatted.replace(/\s+[-–—]\s+/g, '\n- ');

    // 4. Collapse duplicate horizontal spaces and trim
    return formatted.replace(/[ \t]{2,}/g, ' ').trim();
};

export function isRangeOverlapping(
    start: number,
    end: number,
    existingRanges: Array<{ start: number; end: number }>
): boolean {
    return existingRanges.some(range => start < range.end && end > range.start);
}

const EDGE_PUNCT_RE = /^[.,!?;:"'()[\]{}«»„“”…—–\s]+|[.,!?;:"'()[\]{}«»„“”…—–\s]+$/g;

function mergeTranslations(existing: string[], incoming: string[], prepend = false): string[] {
    const seen = new Set<string>();
    const result: string[] = [];
    for (const raw of prepend ? [...incoming, ...existing] : [...existing, ...incoming]) {
        const trimmed = raw.trim();
        if (trimmed && !seen.has(trimmed.toLowerCase())) {
            seen.add(trimmed.toLowerCase());
            result.push(trimmed);
        }
    }
    return result;
}

type CueWord = Pick<DictionaryItem, 'highlightedText' | 'translatedText' | 'definition' | 'status' | 'repetitionLevel'>;

export const indexSubtitleWords = (items: readonly CueWord[]) =>
    indexCueCandidates(items, item => item.highlightedText || '');

/**
 * Highlights dictionary words within subtitle text with tooltips and styling.
 */
export const renderHighlightedSubtitle = (
    text: string,
    dictionary: DictionaryItem[] | ReturnType<typeof indexSubtitleWords>,
    customWordClass?: string,
    onboardingUnderlineWords?: string[],
    local: CueWord[] = []
): React.ReactNode => {
    if (!text) return null;

    const lookup = Array.isArray(dictionary) ? indexSubtitleWords(dictionary) : dictionary;
    const highlightedWords = [...lookup(text), ...local];
    const wordMap = new Map<string, { translations: string[]; srsTier: SrsTier }>();

    for (const item of highlightedWords) {
        const searchTerm = item.highlightedText?.trim().replace(EDGE_PUNCT_RE, '').toLowerCase();
        if (!searchTerm) continue;

        const tier = getSrsTier(item.status, item.repetitionLevel);
        if (!wordMap.has(searchTerm)) {
            wordMap.set(searchTerm, { translations: [], srsTier: tier });
        }

        const entry = wordMap.get(searchTerm)!;
        if (tier === 'mastered' || (tier === 'learning' && entry.srsTier === 'new')) {
            entry.srsTier = tier;
        }

        const translation = item.translatedText && item.translatedText.trim()
            ? item.translatedText.trim()
            : item.definition && item.definition.trim()
                ? item.definition.trim()
                : null;

        if (translation) {
            entry.translations.push(translation);
        }
    }

    const sortedSearchTerms = Array.from(wordMap.keys()).sort((a, b) => b.length - a.length);

    const allMatches: Array<{
        start: number;
        end: number;
        translations: string[];
        definition: string;
        originalText: string;
        srsTier: SrsTier;
        isPhrase: boolean;
        isExact: boolean;
        matchedTerm: string;
    }> = [];

    const sharesCanonicalLemma = (a: string, b: string): boolean => {
        if (a === b) return true;
        const lemmasA = getCanonicalLemmas(a);
        const lemmasB = getCanonicalLemmas(b);
        return lemmasA.some((l) => lemmasB.includes(l));
    };

    for (const searchTerm of sortedSearchTerms) {
        const entry = wordMap.get(searchTerm)!;
        const uniqueTranslations = mergeTranslations([], entry.translations);

        const isPhrase = searchTerm.includes(' ');
        let searchIndex = 0;

        while (searchIndex < text.length) {
            const matchResult = isPhrase
                ? findPhraseMatch(text, searchTerm, searchIndex)
                : findWordMatch(text, searchTerm, searchIndex);

            if (!matchResult.found) break;

            if (matchResult.isValid) {
                const start = matchResult.start!;
                const end = matchResult.end!;
                const originalWord = text.slice(start, end);
                const isExact = originalWord.toLowerCase() === searchTerm;
                const overlapping = allMatches.find(r => start < r.end && end > r.start);

                if (!overlapping) {
                    allMatches.push({
                        start, end, translations: uniqueTranslations, definition: '',
                        originalText: originalWord, srsTier: entry.srsTier, isPhrase, isExact,
                        matchedTerm: searchTerm,
                    });
                } else if (
                    (!isPhrase && !overlapping.isPhrase) ||
                    (isPhrase && overlapping.isPhrase && overlapping.start === start && overlapping.end === end)
                ) {
                    if (isExact && !overlapping.isExact) {
                        overlapping.start = start;
                        overlapping.end = end;
                        overlapping.originalText = originalWord;
                        overlapping.translations = uniqueTranslations;
                        overlapping.srsTier = entry.srsTier;
                        overlapping.isExact = true;
                        overlapping.matchedTerm = searchTerm;
                    } else if (
                        isExact === overlapping.isExact &&
                        (isExact || sharesCanonicalLemma(searchTerm, overlapping.matchedTerm))
                    ) {
                        overlapping.translations = mergeTranslations(overlapping.translations, uniqueTranslations);
                        if (entry.srsTier === 'mastered' || (entry.srsTier === 'learning' && overlapping.srsTier === 'new')) {
                            overlapping.srsTier = entry.srsTier;
                        }
                    }
                }
            }

            searchIndex = matchResult.nextSearchIndex;
        }
    }

    const underlineMatches: Array<{
        start: number;
        end: number;
        originalText: string;
    }> = [];

    if (onboardingUnderlineWords && onboardingUnderlineWords.length > 0) {
        let count = 0;
        for (const term of onboardingUnderlineWords) {
            if (count >= 2) break;
            const searchTerm = term.trim().toLowerCase();
            if (!searchTerm) continue;
            const isPhrase = searchTerm.includes(' ');
            const matchResult = isPhrase
                ? findPhraseMatch(text, searchTerm, 0)
                : findWordMatch(text, searchTerm, 0);

            if (
                matchResult.found &&
                matchResult.isValid &&
                !isRangeOverlapping(matchResult.start!, matchResult.end!, allMatches) &&
                !isRangeOverlapping(matchResult.start!, matchResult.end!, underlineMatches)
            ) {
                underlineMatches.push({
                    start: matchResult.start!,
                    end: matchResult.end!,
                    originalText: text.slice(matchResult.start!, matchResult.end!)
                });
                count++;
            }
        }
    }

    const escapeHtmlAttribute = (str: string) => {
        if (!str) return '';
        return str
            .replace(/&/g, '&amp;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#x27;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;');
    };

    const combinedMatches: Array<{
        start: number;
        end: number;
        html: string;
    }> = [];

    for (const match of allMatches) {
        const escapedTranslation = escapeHtmlAttribute(match.translations.join(', '));
        const escapedDefinition = escapeHtmlAttribute(match.definition);
        const escapedOriginalText = match.originalText
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;');

        const tierClass = match.srsTier === 'mastered'
            ? styles.srsMastered
            : match.srsTier === 'learning'
                ? styles.srsLearning
                : styles.srsNew;
        const spanClass = customWordClass || `${styles.dictionaryWord} ${tierClass}`;
        const spanHtml = `<span class="${spanClass}" data-srs-tier="${match.srsTier}" data-translation="${escapedTranslation}" data-definition="${escapedDefinition}">${escapedOriginalText}</span>`;
        combinedMatches.push({
            start: match.start,
            end: match.end,
            html: spanHtml,
        });
    }

    for (const match of underlineMatches) {
        const escapedOriginalText = match.originalText
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;');
        const spanHtml = `<span class="${styles.onboardingUnderline}">${escapedOriginalText}</span>`;
        combinedMatches.push({
            start: match.start,
            end: match.end,
            html: spanHtml,
        });
    }

    combinedMatches.sort((a, b) => b.start - a.start);

    let result = text;
    for (const match of combinedMatches) {
        result = result.slice(0, match.start) + match.html + result.slice(match.end);
    }

    result = result.replace(/\n/g, '<br>');

    return <span key={highlightedWords.length} dangerouslySetInnerHTML={{ __html: result }} />;
};

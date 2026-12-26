import { cleanSubtitleText, cleanSubtitleSelection } from '../../../utils/subtitleCleaner';
import { popoverPosition } from '../../shared/popoverPosition';
import { SelectionPosition } from '../types';

/** The upper side of the subtitle bar. */
const SUBTITLE_DEPTH = 14;

/**
 * Gets extended subtitle context by combining previous, current, and next subtitles.
 */
export const getExtendedSubtitleContext = (
    subtitlesForVideo: Array<{ text: string; [key: string]: any }> | null,
    currentSubtitle: string | null,
    cueStartMs?: number
): string => {
    if (!Array.isArray(subtitlesForVideo) || !currentSubtitle) {
        return cleanSubtitleSelection(currentSubtitle || '');
    }

    const currentIndex = subtitlesForVideo.findIndex(sub =>
        sub.text === currentSubtitle && (cueStartMs === undefined || sub.startTimeMs === cueStartMs)
    );
    if (currentIndex === -1) {
        return cleanSubtitleSelection(currentSubtitle);
    }

    const contextParts: string[] = [];
    if (currentIndex > 0) {
        contextParts.push(cleanSubtitleText(subtitlesForVideo[currentIndex - 1].text));
    }
    contextParts.push(cleanSubtitleText(currentSubtitle));
    if (currentIndex < subtitlesForVideo.length - 1) {
        contextParts.push(cleanSubtitleText(subtitlesForVideo[currentIndex + 1].text));
    }

    return cleanSubtitleSelection(contextParts.join(' '));
};

/**
 * Finds the whole sentence containing the selected text using punctuation,
 * boundary matching, or a surrounding contextual window.
 */
export const findSentenceForSubtitle = (
    selected: string | null,
    currentSubtitle: string | null,
    subtitlesForVideo: Array<{ text: string; [key: string]: any }> | null,
    cueStartMs?: number
): string | null => {
    if (!selected || !currentSubtitle) {
        return null;
    }

    try {
        const fullExtendedContext = getExtendedSubtitleContext(subtitlesForVideo, currentSubtitle, cueStartMs);
        const cleanedContext = cleanSubtitleSelection(fullExtendedContext);
        const escapedSelection = selected.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

        const selectionIndex = cleanedContext.toLowerCase().indexOf(selected.toLowerCase());
        if (selectionIndex === -1) {
            return cleanSubtitleSelection(currentSubtitle);
        }

        // Strategy 1: Sentence with terminating punctuation
        const sentenceRegex = new RegExp(`[^.!?]*\\b${escapedSelection}\\b[^.!?]*[.!?]+`, 'gi');
        const sentenceMatches = cleanedContext.match(sentenceRegex);
        if (Array.isArray(sentenceMatches) && sentenceMatches.length > 0) {
            return cleanSubtitleSelection(sentenceMatches[0]);
        }

        // Strategy 2: Logical boundary matching
        const logicalBoundaryRegex = new RegExp(
            `(?:^|[.!?]\\s+)([^.!?]*\\b${escapedSelection}\\b[^.!?]*)(?:[.!?]|$)`,
            'gi'
        );
        const logicalMatches = cleanedContext.match(logicalBoundaryRegex);
        if (Array.isArray(logicalMatches) && logicalMatches.length > 0) {
            return cleanSubtitleSelection(logicalMatches[0].replace(/^[.!?]\s+/, ''));
        }

        // Strategy 3: Surrounding context window
        const words = cleanedContext.split(/\s+/);
        const selectedWords = selected.split(/\s+/);
        const selectedStartIndex = words.findIndex((_word, idx) => {
            const phrase = words.slice(idx, idx + selectedWords.length).join(' ');
            return phrase.toLowerCase() === selected.toLowerCase();
        });

        if (selectedStartIndex !== -1) {
            const contextWindowSize = 10;
            const startIdx = Math.max(0, selectedStartIndex - contextWindowSize);
            const endIdx = Math.min(words.length, selectedStartIndex + selectedWords.length + contextWindowSize);
            return words.slice(startIdx, endIdx).join(' ');
        }

        return fullExtendedContext.length > currentSubtitle.length
            ? cleanedContext
            : cleanSubtitleSelection(currentSubtitle);
    } catch {
        return cleanSubtitleSelection(currentSubtitle);
    }
};

/** The whole subtitle around a word: what stands next to the word must not cover the sentence. */
export const subtitleBlock = (element: Element | null) => {
    const subtitle = element?.closest('[class*="currentSubtitleContainer"]')?.getBoundingClientRect();
    return subtitle && { top: subtitle.top - SUBTITLE_DEPTH, bottom: subtitle.bottom };
};

/** Stands above or below the whole subtitle, so that the sentence stays in sight. */
export const calculatePopoverPosition = (range: Range, showBelow?: boolean): SelectionPosition | null => {
    const node = range.commonAncestorContainer;
    const element = node.nodeType === Node.ELEMENT_NODE ? (node as HTMLElement) : node.parentElement;
    return popoverPosition(range.getBoundingClientRect(), { block: subtitleBlock(element), showBelow });
};

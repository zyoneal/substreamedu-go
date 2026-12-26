import { useState, useEffect } from 'react';
import type { WordTooltipState } from '../../shared/WordTooltip';
import { subtitleBlock } from '../utils/subtitleTranslationUtils';
import styles from '../css/VideoPlayerPopover.module.css';

const HTML_ENTITY_MAP: Record<string, string> = {
    '&amp;': '&',
    '&lt;': '<',
    '&gt;': '>',
    '&quot;': '"',
    '&#x27;': "'",
    '&#39;': "'",
};

const decodeHtmlEntities = (str: string): string => {
    if (!str || !str.includes('&')) return str;
    return str.replace(/&(amp|lt|gt|quot|#x27|#39);/g, (entity) => HTML_ENTITY_MAP[entity] ?? entity);
};

export const useWordTooltip = () => {
    const [tooltipState, setTooltipState] = useState<WordTooltipState | null>(null);

    useEffect(() => {
        let activeTarget: HTMLElement | null = null;

        const isDictionaryWordTarget = (target: HTMLElement | null): boolean => {
            if (!target) return false;
            return (
                (Boolean(styles.dictionaryWord) && target.classList.contains(styles.dictionaryWord)) ||
                target.classList.contains('dictionaryWord')
            );
        };

        const handleMouseOver = (e: MouseEvent) => {
            const target = e.target as HTMLElement | null;
            if (!isDictionaryWordTarget(target) || !target || activeTarget === target) {
                return;
            }
            activeTarget = target;

            const translationRaw = target.getAttribute('data-translation');
            const translation = translationRaw ? decodeHtmlEntities(translationRaw).trim() : '';
            const word = target.textContent;

            if (word && translation) {
                const rect = target.getBoundingClientRect();
                setTooltipState({
                    text: translation,
                    x: rect.left + rect.width / 2,
                    y: subtitleBlock(target)?.top ?? rect.top,
                });
            }
        };

        const handleMouseOut = (e: MouseEvent) => {
            const target = e.target as HTMLElement | null;
            if (isDictionaryWordTarget(target)) {
                activeTarget = null;
                setTooltipState(null);
            }
        };

        document.addEventListener('mouseover', handleMouseOver);
        document.addEventListener('mouseout', handleMouseOut);

        return () => {
            document.removeEventListener('mouseover', handleMouseOver);
            document.removeEventListener('mouseout', handleMouseOut);
        };
    }, []);

    return {
        tooltipState,
        setTooltipState,
    };
};

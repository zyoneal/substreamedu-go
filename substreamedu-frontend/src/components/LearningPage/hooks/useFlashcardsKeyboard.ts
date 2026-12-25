import { useEffect, useLayoutEffect, useRef } from 'react';

export interface UseFlashcardsKeyboardOptions {
    enabled: boolean;
    currentIndex: number;
    totalCards: number;
    revealLevel: 0 | 1 | 2 | 3;
    currentCard?: {
        id: number;
        definition?: string | null;
        translatedText?: string | null;
    } | null;
    isInFlight: boolean;
    onPrevCard: () => void;
    onNextCard: () => void;
    onRevealNext: () => void;
    onRateAgain: () => void;
    onRateGood: () => void;
}

/**
 * Encapsulates keyboard shortcuts for reviewing flashcards.
 * Supports Left/Right navigation, Space/Enter reveal progression, and 1/2 SRS ratings.
 */
export const useFlashcardsKeyboard = (options: UseFlashcardsKeyboardOptions): void => {
    // One listener for the whole session. Adding it again on every render lost the first key press:
    // another listener for that press re-rendered the page before this one was called.
    const latest = useRef(options);
    useLayoutEffect(() => { latest.current = options; });

    useEffect(() => {
        const handleKeyPress = (event: KeyboardEvent) => {
            const {
                enabled, currentIndex, totalCards, revealLevel, currentCard, isInFlight,
                onPrevCard, onNextCard, onRevealNext, onRateAgain, onRateGood,
            } = latest.current;
            if (!enabled || isInFlight || !currentCard) return;

            const hasDef = Boolean(currentCard.definition && currentCard.definition.trim());
            const hasTrans = Boolean(currentCard.translatedText && currentCard.translatedText.trim());
            const maxLevel = hasDef ? (hasTrans ? 3 : 2) : (hasTrans ? 2 : 1);

            if (event.repeat || document.querySelector('[role="dialog"][aria-modal="true"]')) return;
            // A focused control keeps its own keys: Enter presses a button, arrows change a list.
            const control = event.target instanceof Element ? event.target.closest('button, [role="button"], a, input, select, textarea') : null;
            if (control && (event.key === ' ' || event.key === 'Enter' || control.matches('input, select, textarea'))) return;

            switch (event.key) {
                case 'ArrowLeft':
                    event.preventDefault();
                    if (currentIndex > 0) onPrevCard();
                    break;
                case 'ArrowRight':
                    event.preventDefault();
                    if (currentIndex < totalCards - 1) onNextCard();
                    break;
                case ' ':
                case 'Enter':
                    event.preventDefault();
                    if (revealLevel < maxLevel) {
                        onRevealNext();
                    }
                    break;
                case '1':
                    event.preventDefault();
                    if (revealLevel >= 1) {
                        onRateAgain();
                    }
                    break;
                case '2':
                    event.preventDefault();
                    if (revealLevel >= 1) {
                        onRateGood();
                    }
                    break;
            }
        };

        window.addEventListener('keydown', handleKeyPress);
        return () => window.removeEventListener('keydown', handleKeyPress);
    }, []);
};

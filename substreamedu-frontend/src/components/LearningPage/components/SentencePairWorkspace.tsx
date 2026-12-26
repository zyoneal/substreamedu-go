import React, { useState, useRef, useCallback } from 'react';
import { useIntl } from 'react-intl';
import { ArrowLeft, ArrowRight } from 'lucide-react';

import { DictionaryService, EvaluateSentenceResult } from '../../../services/DictionaryService';
import type { DictionaryItem, Rating } from '../hooks/useFlashcardsSession';
import { decodeHtmlEntities } from '../utils/storyHighlightUtils';
import { detectTargetWordInSentence, formatCardMeaning } from '../utils/pairSessionUtils';
import { nativeLanguage } from '../../../utils/ukraine';
import room from '../room/Room.module.css';
import { Problem } from './Problem';
import { markInReview, SentenceReview } from './SentenceReview';
import { useNewTask } from './useNewTask';
import { WordBars, wordOf } from './WordBars';
import styles from './Workspace.module.css';

export interface SentencePairWorkspaceProps {
    cards: DictionaryItem[];
    learningLanguage: string;
    fluentLanguage: string;
    playingItemId: number | null;
    /** The answer is being saved. */
    pending?: boolean;
    onPlayPronunciation: (text: string, id: number) => void;
    onWordClick: (word: string) => void;
    onCompletePair: (cardIds: number[], rating: Rating, elapsedMs: number) => void;
}

/** More letters than two rows of a phone hold. */
const LONG_PLACEHOLDER = 56;

export const SentencePairWorkspace: React.FC<SentencePairWorkspaceProps> = ({
    cards,
    learningLanguage,
    fluentLanguage,
    playingItemId,
    pending = false,
    onPlayPronunciation,
    onWordClick,
    onCompletePair,
}) => {
    const intl = useIntl();
    const textareaRef = useRef<HTMLTextAreaElement>(null);
    const pairStartTimeRef = useRef<number>(Date.now());
    /** Answers to an earlier pair are dropped. */
    const generation = useRef(0);

    const [sentence, setSentence] = useState('');
    const [isEvaluating, setIsEvaluating] = useState(false);
    const [checked, setChecked] = useState<{ sentence: string; result: EvaluateSentenceResult } | null>(null);
    const [evalError, setEvalError] = useState<string | null>(null);

    useNewTask(cards, useCallback(() => {
        generation.current++;
        setSentence('');
        setIsEvaluating(false);
        setChecked(null);
        setEvalError(null);
        pairStartTimeRef.current = Date.now();
    }, []));

    const trimmed = sentence.trim();
    const result = checked?.result ?? null;
    const isEdited = checked !== null && checked.sentence !== trimmed;
    const canCheck = Boolean(trimmed) && !isEvaluating && !pending;

    const handleEvaluate = async () => {
        if (!canCheck || cards.length === 0) return;
        const attempt = generation.current;
        setIsEvaluating(true);
        setEvalError(null);

        try {
            const payload = cards.map((card) => ({
                word: wordOf(card),
                meaning: formatCardMeaning(card),
                context: card.context ? decodeHtmlEntities(card.context).trim() : '',
            }));
            const evaluation = await DictionaryService.evaluateSentencePair(
                payload,
                trimmed,
                learningLanguage || 'en',
                nativeLanguage(fluentLanguage)
            );
            if (attempt === generation.current) setChecked({ sentence: trimmed, result: evaluation });
        } catch (err) {
            if (attempt !== generation.current) return;
            console.error('Pair sentence evaluation failed:', err);
            setEvalError(
                intl.formatMessage({
                    id: 'flashcards.pair.errorFallback',
                    defaultMessage: 'Could not reach AI evaluator. Please try again.',
                })
            );
        } finally {
            if (attempt === generation.current) setIsEvaluating(false);
        }
    };

    const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
        if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
            e.preventDefault();
            void handleEvaluate();
        }
    };

    const handleAdvance = (rating: Rating) => {
        onCompletePair(cards.map((c) => c.id), rating, Math.max(500, Date.now() - pairStartTimeRef.current));
    };

    if (cards.length === 0) {
        return null;
    }

    const isPair = cards.length > 1;
    const placeholder = isPair
        ? intl.formatMessage(
              { id: 'flashcards.pair.placeholderTwo', defaultMessage: 'Combine "{first}" and "{second}" in one natural sentence...' },
              { first: wordOf(cards[0]), second: wordOf(cards[1]) }
          )
        : intl.formatMessage(
              { id: 'flashcards.pair.placeholderOne', defaultMessage: 'Write a natural sentence using "{first}"...' },
              { first: wordOf(cards[0]) }
          );
    const checkLabel = isEvaluating
        ? intl.formatMessage({ id: 'flashcards.pair.checking', defaultMessage: 'Checking...' })
        : result
          ? intl.formatMessage({ id: 'flashcards.pair.recheckAI', defaultMessage: 'Re-check with AI' })
          : intl.formatMessage({ id: 'flashcards.pair.checkAI', defaultMessage: 'Check with AI' });
    const isApproved = Boolean(result?.is_correct);
    const isWaitingForEdit = result !== null && !isApproved && !isEdited && !isEvaluating;

    return (
        <>
            <div className={styles.workspace} data-testid="sentence-pair-workspace">
                <WordBars
                    cards={cards}
                    busy={isEvaluating}
                    playingItemId={playingItemId}
                    onPlay={onPlayPronunciation}
                    onWordClick={onWordClick}
                    markOf={(card, index) => {
                        const required = intl.formatMessage({ id: 'flashcards.pair.required', defaultMessage: 'Use in sentence' });
                        const mark = result && !isEdited ? markInReview(intl, result, card, index) : null;
                        if (mark) return mark;
                        const done = detectTargetWordInSentence(sentence, wordOf(card));
                        return {
                            done,
                            text: done
                                ? intl.formatMessage({ id: 'flashcards.pair.included', defaultMessage: 'Included' })
                                : required,
                        };
                    }}
                />

                <section aria-label={intl.formatMessage({ id: 'flashcards.pair.composer', defaultMessage: 'Sentence composer' })}>
                    <div className={styles.task}>
                        <label htmlFor="sentence-pair-input" className={styles.label}>
                            {isPair
                                ? intl.formatMessage({ id: 'flashcards.pair.promptTwo', defaultMessage: 'Write one sentence using both words' })
                                : intl.formatMessage({ id: 'flashcards.pair.promptOne', defaultMessage: 'Write one sentence using this word' })}
                        </label>
                        <span className={styles.shortcut}>
                            {intl.formatMessage({ id: 'flashcards.pair.shortcutHint', defaultMessage: 'Ctrl/Cmd + Enter to check' })}
                        </span>
                    </div>
                    <div className={styles.sheet}>
                        <textarea
                            ref={textareaRef}
                            id="sentence-pair-input"
                            className={styles.sentence}
                            rows={placeholder.length > LONG_PLACEHOLDER ? 3 : 2}
                            value={sentence}
                            onChange={(e) => {
                                setSentence(e.target.value);
                                if (evalError) setEvalError(null);
                            }}
                            onKeyDown={handleKeyDown}
                            placeholder={placeholder}
                            readOnly={isEvaluating}
                        />
                    </div>
                    {evalError && (
                        <Problem>{evalError}</Problem>
                    )}
                </section>

                {checked && (
                    <SentenceReview review={checked.result} sentence={checked.sentence} playingItemId={playingItemId}
                        onPlay={onPlayPronunciation} />
                )}
            </div>

            <div className={room.bar}>
                {!isApproved ? (
                    <button type="button" className={room.forgot} onClick={() => handleAdvance('again')} disabled={isEvaluating || pending}>
                        <ArrowLeft size={24} aria-hidden="true" />
                        <span>{intl.formatMessage({ id: 'flashcards.pair.repeatLater', defaultMessage: 'Repeat later' })}</span>
                    </button>
                ) : isEdited && (
                    <button type="button" className={room.forgot} onClick={() => void handleEvaluate()} disabled={!canCheck}>
                        <span>{checkLabel}</span>
                    </button>
                )}
                {isApproved ? (
                    <button type="button" className={room.strong} onClick={() => handleAdvance('good')} disabled={isEvaluating || pending}>
                        <span>
                            {isPair
                                ? intl.formatMessage({ id: 'flashcards.pair.nextPair', defaultMessage: 'Next pair' })
                                : intl.formatMessage({ id: 'flashcards.pair.nextCard', defaultMessage: 'Continue' })}
                        </span>
                        <ArrowRight size={24} aria-hidden="true" />
                    </button>
                ) : isWaitingForEdit ? (
                    <button type="button" className={room.strong} onClick={() => textareaRef.current?.focus()} disabled={pending}>
                        <span>{intl.formatMessage({ id: 'flashcards.pair.editSentence', defaultMessage: 'Edit & re-check' })}</span>
                    </button>
                ) : (
                    <button type="button" className={room.strong} onClick={() => void handleEvaluate()} disabled={!canCheck}>
                        <span>{checkLabel}</span>
                    </button>
                )}
            </div>
        </>
    );
};

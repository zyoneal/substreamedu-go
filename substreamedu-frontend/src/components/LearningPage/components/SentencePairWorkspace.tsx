import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useIntl } from 'react-intl';

import Volume2 from 'lucide-react/dist/esm/icons/volume-2';
import Eye from 'lucide-react/dist/esm/icons/eye';
import EyeOff from 'lucide-react/dist/esm/icons/eye-off';
import Lightbulb from 'lucide-react/dist/esm/icons/sparkles';
import Check from 'lucide-react/dist/esm/icons/check';
import X from 'lucide-react/dist/esm/icons/x';
import ArrowRight from 'lucide-react/dist/esm/icons/arrow-right';
import RotateCcw from 'lucide-react/dist/esm/icons/rotate-ccw';
import AlertCircle from 'lucide-react/dist/esm/icons/alert-circle';
import PenLine from 'lucide-react/dist/esm/icons/pen-line';

import {
    DictionaryService,
    EvaluateSentenceResult,
} from '../../../services/DictionaryService';
import { Button, Badge, Textarea, CopyButton } from '../../ui';
import type { DictionaryItem, Rating } from '../hooks/useFlashcardsSession';
import { decodeHtmlEntities } from '../utils/storyHighlightUtils';
import {
    detectTargetWordInSentence,
    formatCardMeaning,
} from '../utils/pairSessionUtils';
import styles from './SentencePairWorkspace.module.css';
import { nativeLanguage } from '../../../utils/ukraine';

export interface SentencePairWorkspaceProps {
    cards: DictionaryItem[];
    learningLanguage: string;
    fluentLanguage: string;
    playingItemId: number | null;
    onPlayPronunciation: (text: string, id: number) => void;
    onWordClick: (word: string) => void;
    onCompletePair: (cardIds: number[], rating: Rating, elapsedMs: number) => void;
}

export const SentencePairWorkspace: React.FC<SentencePairWorkspaceProps> = ({
    cards,
    learningLanguage,
    fluentLanguage,
    playingItemId,
    onPlayPronunciation,
    onWordClick,
    onCompletePair,
}) => {
    const intl = useIntl();
    const textareaRef = useRef<HTMLTextAreaElement>(null);
    const pairStartTimeRef = useRef<number>(Date.now());

    const pairSignature = useMemo(() => cards.map((c) => c.id).join('-'), [cards]);

    const [sentence, setSentence] = useState('');
    const [revealedHints, setRevealedHints] = useState<Record<number, boolean>>({});
    const [isEvaluating, setIsEvaluating] = useState(false);
    const [evalResult, setEvalResult] = useState<EvaluateSentenceResult | null>(null);
    const [evalError, setEvalError] = useState<string | null>(null);

    useEffect(() => {
        setSentence('');
        setRevealedHints({});
        setIsEvaluating(false);
        setEvalResult(null);
        setEvalError(null);
        pairStartTimeRef.current = Date.now();
    }, [pairSignature]);

    const toggleHint = useCallback((cardId: number) => {
        setRevealedHints((prev) => ({
            ...prev,
            [cardId]: !prev[cardId],
        }));
    }, []);

    const handleEvaluate = useCallback(async () => {
        const trimmed = sentence.trim();
        if (!trimmed || cards.length === 0 || isEvaluating) return;

        setIsEvaluating(true);
        setEvalError(null);

        try {
            const payload = cards.map((card) => ({
                word: decodeHtmlEntities(card.highlightedText || '').trim(),
                meaning: formatCardMeaning(card),
                context: card.context ? decodeHtmlEntities(card.context).trim() : '',
            }));

            const result = await DictionaryService.evaluateSentencePair(
                payload,
                trimmed,
                learningLanguage || 'en',
                nativeLanguage(fluentLanguage)
            );

            setEvalResult(result);
        } catch (err) {
            console.error('Pair sentence evaluation failed:', err);
            setEvalError(
                intl.formatMessage({
                    id: 'flashcards.pair.errorFallback',
                    defaultMessage: 'Could not reach AI evaluator. Please try again.',
                })
            );
        } finally {
            setIsEvaluating(false);
        }
    }, [sentence, cards, isEvaluating, learningLanguage, fluentLanguage, intl]);

    const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
        if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
            e.preventDefault();
            void handleEvaluate();
        }
    };

    const handleAdvance = (rating: Rating) => {
        const elapsedMs = Math.max(500, Date.now() - pairStartTimeRef.current);
        onCompletePair(
            cards.map((c) => c.id),
            rating,
            elapsedMs
        );
    };

    const handleFocusRewrite = () => {
        textareaRef.current?.focus();
    };

    if (cards.length === 0) {
        return null;
    }

    const firstWord = decodeHtmlEntities(cards[0]?.highlightedText || '').trim();
    const secondWord = cards[1] ? decodeHtmlEntities(cards[1].highlightedText || '').trim() : '';

    const placeholderText =
        cards.length > 1
            ? intl.formatMessage(
                  {
                      id: 'flashcards.pair.placeholderTwo',
                      defaultMessage: 'Combine "{first}" and "{second}" in one natural sentence...',
                  },
                  { first: firstWord, second: secondWord }
              )
            : intl.formatMessage(
                  {
                      id: 'flashcards.pair.placeholderOne',
                      defaultMessage: 'Write a natural sentence using "{first}"...',
                  },
                  { first: firstWord }
              );

    const statusBadgeConfig = (() => {
        if (!evalResult) return null;
        switch (evalResult.status) {
            case 'native':
                return {
                    variant: 'success' as const,
                    label: intl.formatMessage({ id: 'flashcards.pair.statusNative', defaultMessage: 'Native' }),
                };
            case 'natural':
                return {
                    variant: 'success' as const,
                    label: intl.formatMessage({ id: 'flashcards.pair.statusNatural', defaultMessage: 'Natural' }),
                };
            case 'minor_issues':
                return {
                    variant: 'warning' as const,
                    label: intl.formatMessage({ id: 'flashcards.pair.statusMinorIssues', defaultMessage: 'Needs polish' }),
                };
            default:
                return {
                    variant: 'danger' as const,
                    label: intl.formatMessage({ id: 'flashcards.pair.statusIncorrect', defaultMessage: 'Needs correction' }),
                };
        }
    })();

    const showCorrectionBox = Boolean(
        evalResult &&
            evalResult.improved_version &&
            evalResult.improved_version.trim() &&
            (!evalResult.is_correct ||
                evalResult.improved_version.trim().toLowerCase() !== sentence.trim().toLowerCase())
    );

    const feedbackToneClass = evalResult
        ? evalResult.is_correct
            ? styles.feedbackCorrect
            : evalResult.status === 'minor_issues'
              ? styles.feedbackWarning
              : styles.feedbackIncorrect
        : '';

    return (
        <div className={styles.workspace} data-testid="sentence-pair-workspace">
            {/* 2-Card Target Grid */}
            <div
                className={`${styles.pairGrid} ${cards.length === 1 ? styles.pairGridSingle : ''}`}
            >
                {cards.map((card, index) => {
                    const cleanWord = decodeHtmlEntities(card.highlightedText || '').trim();
                    const cleanTranscription = card.transcription
                        ? card.transcription.replace(/^[/[\s]+|[/\]\s]+$/g, '').trim()
                        : '';
                    const meaning = formatCardMeaning(card);
                    const cleanContext = card.context ? decodeHtmlEntities(card.context).trim() : '';
                    const isMatched = detectTargetWordInSentence(sentence, cleanWord);
                    const isHintOpen = Boolean(revealedHints[card.id]);

                    return (
                        <article
                            key={card.id}
                            className={`${styles.wordCard} ${isMatched ? styles.wordCardMatched : ''}`}
                            data-testid={`pair-card-${index + 1}`}
                        >
                            <div>
                                <div className={styles.wordCardTop}>
                                    <div className={styles.wordCardMeta}>
                                        <span className={styles.cardIndex}>
                                            {intl.formatMessage(
                                                { id: 'flashcards.pair.wordLabel', defaultMessage: 'Card {index}' },
                                                { index: index + 1 }
                                            )}
                                        </span>
                                        <Badge variant={isMatched ? 'success' : 'outline'}>
                                            {isMatched ? (
                                                <>
                                                    <Check size={11} aria-hidden="true" />
                                                    <span>
                                                        {intl.formatMessage({
                                                            id: 'flashcards.pair.included',
                                                            defaultMessage: 'Included',
                                                        })}
                                                    </span>
                                                </>
                                            ) : (
                                                <span>
                                                    {intl.formatMessage({
                                                        id: 'flashcards.pair.required',
                                                        defaultMessage: 'Use in sentence',
                                                    })}
                                                </span>
                                            )}
                                        </Badge>
                                    </div>

                                    {cleanWord && (
                                        <button
                                            type="button"
                                            className={styles.audioBtn}
                                            onClick={() => onPlayPronunciation(cleanWord, card.id)}
                                            disabled={playingItemId === card.id}
                                            aria-label={intl.formatMessage({ id: 'flashcards.pair.listen', defaultMessage: 'Listen to {word}' }, { word: cleanWord })}
                                        >
                                            <Volume2 size={16} aria-hidden="true" />
                                        </button>
                                    )}
                                </div>

                                <div className={styles.wordBody}>
                                    <h2 className={styles.targetWord}>
                                        <button
                                            type="button"
                                            onClick={() => cleanWord && onWordClick(cleanWord)}
                                            style={{ all: 'inherit', background: 'transparent', border: 'none', padding: 0, margin: 0, cursor: 'pointer' }}
                                        >
                                            {cleanWord}
                                        </button>
                                    </h2>
                                    {cleanTranscription && (
                                        <p className={styles.transcription}>[{cleanTranscription}]</p>
                                    )}
                                </div>

                                {isHintOpen && (
                                    <div className={styles.hintPanel}>
                                        {meaning && <p className={styles.hintMeaning}>{meaning}</p>}
                                        {cleanContext && (
                                            <p className={styles.hintContext}>&ldquo;{cleanContext}&rdquo;</p>
                                        )}
                                        {card.note && card.note.trim() && (
                                            <p className={styles.hintNote}>{card.note.trim()}</p>
                                        )}
                                    </div>
                                )}
                            </div>

                            {(meaning || cleanContext || (card.note && card.note.trim())) && (
                                <button
                                    type="button"
                                    className={styles.hintToggle}
                                    onClick={() => toggleHint(card.id)}
                                    aria-expanded={isHintOpen}
                                >
                                    {isHintOpen ? (
                                        <>
                                            <EyeOff size={13} aria-hidden="true" />
                                            <span>
                                                {intl.formatMessage({
                                                    id: 'flashcards.pair.hideHint',
                                                    defaultMessage: 'Hide meaning',
                                                })}
                                            </span>
                                        </>
                                    ) : (
                                        <>
                                            <Eye size={13} aria-hidden="true" />
                                            <span>
                                                {intl.formatMessage({
                                                    id: 'flashcards.pair.showHint',
                                                    defaultMessage: 'Show meaning',
                                                })}
                                            </span>
                                        </>
                                    )}
                                </button>
                            )}
                        </article>
                    );
                })}
            </div>

            {/* Sentence Composer Panel */}
            <section className={styles.composerCard} aria-label={intl.formatMessage({ id: 'flashcards.pair.composer', defaultMessage: 'Sentence composer' })}>
                <div className={styles.composerHeader}>
                    <label htmlFor="sentence-pair-input" className={styles.composerTitle}>
                        {cards.length > 1
                            ? intl.formatMessage({
                                  id: 'flashcards.pair.promptTwo',
                                  defaultMessage: 'Write one sentence using both words',
                              })
                            : intl.formatMessage({
                                  id: 'flashcards.pair.promptOne',
                                  defaultMessage: 'Write one sentence using this word',
                              })}
                    </label>
                    <span className={styles.shortcutHint}>
                        {intl.formatMessage({
                            id: 'flashcards.pair.shortcutHint',
                            defaultMessage: 'Ctrl/Cmd + Enter to check',
                        })}
                    </span>
                </div>

                <Textarea
                    ref={textareaRef}
                    id="sentence-pair-input"
                    value={sentence}
                    onChange={(e) => {
                        setSentence(e.target.value);
                        if (evalError) setEvalError(null);
                    }}
                    onKeyDown={handleKeyDown}
                    placeholder={placeholderText}
                    disabled={isEvaluating}
                    className={styles.composerTextarea}
                />

                <div className={styles.composerActions}>
                    <div className={styles.primaryActions}>
                        <Button
                            type="button"
                            variant="primary"
                            onClick={() => void handleEvaluate()}
                            disabled={!sentence.trim() || isEvaluating}
                        >
                            <Lightbulb
                                size={15}
                                aria-hidden="true"
                                className={isEvaluating ? styles.spinIcon : undefined}
                            />
                            <span>
                                {isEvaluating
                                    ? intl.formatMessage({
                                          id: 'flashcards.pair.checking',
                                          defaultMessage: 'Checking...',
                                      })
                                    : evalResult && !evalResult.is_correct
                                      ? intl.formatMessage({
                                            id: 'flashcards.pair.recheckAI',
                                            defaultMessage: 'Re-check with AI',
                                        })
                                      : intl.formatMessage({
                                            id: 'flashcards.pair.checkAI',
                                            defaultMessage: 'Check with AI',
                                        })}
                            </span>
                        </Button>
                    </div>

                    {!evalResult && (
                        <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => handleAdvance('again')}
                            disabled={isEvaluating}
                        >
                            <RotateCcw size={14} aria-hidden="true" />
                            <span>
                                {intl.formatMessage({
                                    id: 'flashcards.pair.repeatLater',
                                    defaultMessage: 'Repeat later',
                                })}
                            </span>
                        </Button>
                    )}
                </div>

                {evalError && (
                    <div className={styles.errorBanner} role="alert">
                        <AlertCircle size={16} aria-hidden="true" />
                        <span>{evalError}</span>
                    </div>
                )}

                {evalResult && (
                    <div
                        className={`${styles.feedbackPanel} ${feedbackToneClass}`}
                        role="status"
                        aria-live="polite"
                        data-testid="ai-eval-feedback"
                    >
                        <div className={styles.feedbackTop}>
                            {statusBadgeConfig && (
                                <Badge variant={statusBadgeConfig.variant}>
                                    {evalResult.is_correct ? (
                                        <Check size={12} aria-hidden="true" />
                                    ) : (
                                        <X size={12} aria-hidden="true" />
                                    )}
                                    <span>{statusBadgeConfig.label}</span>
                                </Badge>
                            )}

                            {evalResult.word_checks && evalResult.word_checks.length > 0 && (
                                <div className={styles.wordChecksRow}>
                                    {evalResult.word_checks.map((wc) => {
                                        const ok = wc.used && wc.accurate;
                                        return (
                                            <Badge
                                                key={wc.word}
                                                variant={ok ? 'success' : 'danger'}
                                            >
                                                {ok ? (
                                                    <Check size={11} aria-hidden="true" />
                                                ) : (
                                                    <X size={11} aria-hidden="true" />
                                                )}
                                                <span>{wc.word}</span>
                                            </Badge>
                                        );
                                    })}
                                </div>
                            )}
                        </div>

                        <p className={styles.feedbackText}>{evalResult.feedback}</p>

                        {showCorrectionBox && evalResult.improved_version && (
                            <div className={styles.correctionBox} data-testid="ai-correction-box">
                                <div className={styles.correctionHeader}>
                                    <span className={styles.correctionLabel}>
                                        {!evalResult.is_correct
                                            ? intl.formatMessage({
                                                  id: 'flashcards.pair.correctionLabel',
                                                  defaultMessage: 'How to say it correctly',
                                              })
                                            : intl.formatMessage({
                                                  id: 'flashcards.pair.polishLabel',
                                                  defaultMessage: 'Even more natural',
                                              })}
                                    </span>
                                    <div className={styles.correctionControls}>
                                        <button
                                            type="button"
                                            className={styles.audioBtn}
                                            onClick={() =>
                                                onPlayPronunciation(
                                                    evalResult.improved_version || '',
                                                    -1
                                                )
                                            }
                                            disabled={playingItemId === -1}
                                            aria-label={intl.formatMessage({ id: 'flashcards.pair.listenCorrected', defaultMessage: 'Listen to corrected sentence' })}
                                        >
                                            <Volume2 size={14} aria-hidden="true" />
                                        </button>
                                        <CopyButton
                                            text={evalResult.improved_version}
                                            size="sm"
                                            ariaLabel={intl.formatMessage({ id: 'flashcards.pair.copyCorrected', defaultMessage: 'Copy corrected sentence' })}
                                            copiedLabel={intl.formatMessage({ id: 'common.copied', defaultMessage: 'Copied' })}
                                        />
                                    </div>
                                </div>
                                <p className={styles.correctionSentence}>
                                    {evalResult.improved_version}
                                </p>
                            </div>
                        )}

                        <div className={styles.feedbackActions}>
                            {evalResult.is_correct ? (
                                <Button
                                    type="button"
                                    variant="primary"
                                    onClick={() => handleAdvance('good')}
                                >
                                    <span>
                                        {cards.length > 1
                                            ? intl.formatMessage({
                                                  id: 'flashcards.pair.nextPair',
                                                  defaultMessage: 'Next pair',
                                              })
                                            : intl.formatMessage({
                                                  id: 'flashcards.pair.nextCard',
                                                  defaultMessage: 'Continue',
                                              })}
                                    </span>
                                    <ArrowRight size={15} aria-hidden="true" />
                                </Button>
                            ) : (
                                <>
                                    <Button
                                        type="button"
                                        variant="primary"
                                        onClick={handleFocusRewrite}
                                    >
                                        <PenLine size={15} aria-hidden="true" />
                                        <span>
                                            {intl.formatMessage({
                                                id: 'flashcards.pair.editSentence',
                                                defaultMessage: 'Edit & re-check',
                                            })}
                                        </span>
                                    </Button>
                                    <Button
                                        type="button"
                                        variant="secondary"
                                        onClick={() => handleAdvance('again')}
                                    >
                                        <RotateCcw size={15} aria-hidden="true" />
                                        <span>
                                            {intl.formatMessage({
                                                id: 'flashcards.pair.repeatLater',
                                                defaultMessage: 'Repeat later',
                                            })}
                                        </span>
                                    </Button>
                                </>
                            )}
                        </div>
                    </div>
                )}
            </section>
        </div>
    );
};

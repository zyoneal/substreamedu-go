import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useIntl } from 'react-intl';

import { Mic, Square, Volume2, Eye, EyeOff, RotateCcw, AlertCircle } from 'lucide-react';

import { translateKnown } from '../../../locales/knownMessages';
import {
    DictionaryService,
    VoiceEvaluateResult,
} from '../../../services/DictionaryService';
import { Button, Badge, CopyButton } from '../../ui';
import type { DictionaryItem, Rating } from '../hooks/useFlashcardsSession';
import { useVoiceRecorder } from '../hooks/useVoiceRecorder';
import { decodeHtmlEntities } from '../utils/storyHighlightUtils';
import { formatCardMeaning } from '../utils/pairSessionUtils';
import styles from './VoiceRecallWorkspace.module.css';
import { nativeLanguage } from '../../../utils/ukraine';

export interface VoiceRecallWorkspaceProps {
    cards: DictionaryItem[];
    learningLanguage: string;
    fluentLanguage: string;
    playingItemId: number | null;
    onPlayPronunciation: (text: string, id: number) => void;
    onWordClick: (word: string) => void;
    onCompletePair: (cardIds: number[], rating: Rating, elapsedMs: number) => void;
}

function formatTimer(seconds: number): string {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const VoiceRecallWorkspace: React.FC<VoiceRecallWorkspaceProps> = ({
    cards,
    learningLanguage,
    fluentLanguage,
    playingItemId,
    onPlayPronunciation,
    onWordClick,
    onCompletePair,
}) => {
    const intl = useIntl();
    const generation = useRef(0);
    const startTimeRef = useRef<number>(Date.now());
    const pairSignature = useMemo(() => cards.map((c) => c.id).join('-'), [cards]);

    const [revealedHints, setRevealedHints] = useState<Record<number, boolean>>({});
    const [isEvaluating, setIsEvaluating] = useState(false);
    const [evalResult, setEvalResult] = useState<VoiceEvaluateResult | null>(null);
    const [evalError, setEvalError] = useState<string | null>(null);

    const evaluateRecording = useCallback(
        async (blob: Blob) => {
            if (cards.length === 0 || isEvaluating) return;
            const attempt = generation.current;
            setIsEvaluating(true);
            setEvalError(null);
            try {
                const payload = cards.slice(0, 3).map((card) => ({
                    word: decodeHtmlEntities(card.highlightedText || '').trim(),
                    meaning: formatCardMeaning(card),
                    context: card.context ? decodeHtmlEntities(card.context).trim() : '',
                }));
                const result = await DictionaryService.evaluateVoiceSentence(
                    blob,
                    payload,
                    learningLanguage || 'en',
                    nativeLanguage(fluentLanguage)
                );
                if (attempt === generation.current) setEvalResult(result);
            } catch (error) {
                if (attempt !== generation.current) return;
                setEvalError(error instanceof Error ? error.message :
                    intl.formatMessage({
                        id: 'flashcards.voice.errorFallback',
                        defaultMessage: 'Could not transcribe or evaluate your recording. Please try again.',
                    })
                );
            } finally {
                if (attempt === generation.current) setIsEvaluating(false);
            }
        },
        [cards, isEvaluating, learningLanguage, fluentLanguage, intl]
    );

    const recorder = useVoiceRecorder({
        maxDurationSec: 20,
        onStop: (blob) => {
            void evaluateRecording(blob);
        },
    });

    const resetRecorder = recorder.reset;

    useEffect(() => {
        setRevealedHints({});
        setIsEvaluating(false);
        setEvalResult(null);
        setEvalError(null);
        startTimeRef.current = Date.now();
        resetRecorder();
        return () => { generation.current++; };
    }, [pairSignature, resetRecorder]);

    const toggleHint = useCallback((cardId: number) => {
        setRevealedHints((prev) => ({
            ...prev,
            [cardId]: !prev[cardId],
        }));
    }, []);

    const handleAdvance = (rating: Rating) => {
        const elapsedMs = Math.max(500, Date.now() - startTimeRef.current);
        onCompletePair(
            cards.slice(0, 3).map((c) => c.id),
            rating,
            elapsedMs
        );
    };

    const handleRetry = () => {
        setEvalResult(null);
        setEvalError(null);
        recorder.reset();
    };

    if (cards.length === 0) {
        return null;
    }

    const activeError = evalError || recorder.error;

    return (
        <div className={styles.workspace} data-testid="voice-recall-workspace">
            <div className={`${styles.targetGrid} ${cards.length === 1 ? styles.targetGridSingle : ''}`}>
                {cards.slice(0, 3).map((card) => {
                    const wordText = decodeHtmlEntities(card.highlightedText || '').trim();
                    const isHintVisible = Boolean(revealedHints[card.id]);
                    const meaning = formatCardMeaning(card);
                    return (
                        <div key={card.id} className={styles.wordCard}>
                            <div className={styles.wordCardHeader}>
                                <button
                                    type="button"
                                    className={styles.wordTitle}
                                    onClick={() => onWordClick(wordText)}
                                >
                                    {wordText}
                                </button>
                                <div className={styles.wordActions}>
                                    <button
                                        type="button"
                                        className={styles.iconButton}
                                        aria-label={intl.formatMessage(
                                            { id: 'flashcards.voice.playWord', defaultMessage: 'Play pronunciation for {word}' },
                                            { word: wordText }
                                        )}
                                        aria-pressed={playingItemId === card.id}
                                        onClick={() => onPlayPronunciation(wordText, card.id)}
                                    >
                                        <Volume2 size={15} aria-hidden="true" />
                                    </button>
                                    {meaning && (
                                        <button
                                            type="button"
                                            className={styles.iconButton}
                                            aria-label={intl.formatMessage(
                                                { id: 'flashcards.voice.toggleHint', defaultMessage: 'Toggle meaning for {word}' },
                                                { word: wordText }
                                            )}
                                            aria-expanded={isHintVisible}
                                            onClick={() => toggleHint(card.id)}
                                        >
                                            {isHintVisible ? (
                                                <EyeOff size={15} aria-hidden="true" />
                                            ) : (
                                                <Eye size={15} aria-hidden="true" />
                                            )}
                                        </button>
                                    )}
                                </div>
                            </div>
                            {isHintVisible && meaning && (
                                <p className={styles.hintText}>{meaning}</p>
                            )}
                        </div>
                    );
                })}
            </div>

            <div className={styles.recorderCard}>
                <div className={styles.recorderHeader}>
                    <p className={styles.recorderPrompt}>
                        {intl.formatMessage({
                            id: 'flashcards.voice.prompt',
                            defaultMessage: 'Say one natural sentence aloud using the target word(s) above.',
                        })}
                    </p>
                    <span className={styles.timerText} aria-live="polite">
                        {formatTimer(recorder.elapsedSec)} / {formatTimer(recorder.maxDurationSec)}
                    </span>
                </div>

                <div className={styles.controlsRow}>
                    {recorder.status === 'recording' ? (
                        <Button
                            type="button"
                            variant="destructive"
                            onClick={recorder.stopRecording}
                            aria-pressed={true}
                        >
                            <Square size={14} aria-hidden="true" />
                            <span>
                                {intl.formatMessage({
                                    id: 'flashcards.voice.stop',
                                    defaultMessage: 'Stop & Evaluate',
                                })}
                            </span>
                        </Button>
                    ) : (
                        <Button
                            type="button"
                            variant="primary"
                            disabled={!recorder.isSupported || isEvaluating || recorder.status === 'requesting'}
                            onClick={() => {
                                setEvalResult(null);
                                setEvalError(null);
                                void recorder.startRecording();
                            }}
                            aria-pressed={false}
                        >
                            <Mic size={14} aria-hidden="true" />
                            <span>
                                {isEvaluating
                                    ? intl.formatMessage({
                                          id: 'flashcards.voice.evaluating',
                                          defaultMessage: 'Transcribing & checking...',
                                      })
                                    : intl.formatMessage({
                                          id: 'flashcards.voice.record',
                                          defaultMessage: 'Record sentence',
                                      })}
                            </span>
                        </Button>
                    )}

                    {(evalResult || activeError) && !isEvaluating && recorder.status !== 'recording' && (
                        <Button type="button" variant="secondary" onClick={handleRetry}>
                            <RotateCcw size={14} aria-hidden="true" />
                            <span>
                                {intl.formatMessage({
                                    id: 'flashcards.voice.retry',
                                    defaultMessage: 'Try again',
                                })}
                            </span>
                        </Button>
                    )}
                </div>

                {activeError && (
                    <div className={styles.errorBanner} role="alert">
                        <AlertCircle size={16} aria-hidden="true" />
                        <span>{translateKnown(intl, activeError)}</span>
                    </div>
                )}

                {evalResult && (
                    <div className={styles.resultCard} data-testid="voice-recall-result">
                        <div>
                            <p className={styles.transcriptLabel}>
                                {intl.formatMessage({
                                    id: 'flashcards.voice.transcript',
                                    defaultMessage: 'Transcript',
                                })}
                            </p>
                            <p className={styles.transcriptText}>{evalResult.transcript}</p>
                        </div>

                        {evalResult.word_checks && evalResult.word_checks.length > 0 && (
                            <div className={styles.checksRow}>
                                {evalResult.word_checks.map((wc) => (
                                    <Badge
                                        key={wc.word}
                                        variant={wc.used && wc.accurate ? 'success' : 'danger'}
                                    >
                                        {wc.word}: {wc.used && wc.accurate
                                            ? intl.formatMessage({ id: 'voice.wordUsed', defaultMessage: 'used' })
                                            : wc.used
                                                ? intl.formatMessage({ id: 'voice.wordCheck', defaultMessage: 'check usage' })
                                                : intl.formatMessage({ id: 'voice.wordMissing', defaultMessage: 'missing' })}
                                    </Badge>
                                ))}
                            </div>
                        )}

                        <p className={styles.feedbackText}>{evalResult.feedback}</p>

                        {evalResult.improved_version && evalResult.improved_version !== evalResult.transcript && (
                            <div className={styles.improvedBox}>
                                <span>{evalResult.improved_version}</span>
                                <CopyButton text={evalResult.improved_version} />
                            </div>
                        )}

                        <div className={styles.ratingRow}>
                            <Button type="button" variant="secondary" onClick={() => handleAdvance('again')}>
                                {intl.formatMessage({ id: 'flashcards.again', defaultMessage: 'Again' })}
                            </Button>
                            <Button type="button" variant="primary" onClick={() => handleAdvance('good')}>
                                {intl.formatMessage({ id: 'flashcards.good', defaultMessage: 'Good' })}
                            </Button>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};

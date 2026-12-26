import React, { useCallback, useMemo, useRef, useState } from 'react';
import { useIntl } from 'react-intl';
import { ArrowRight } from 'lucide-react';
import { DictionaryService, EvaluateSentenceResult } from '../../../services/DictionaryService';
import room from '../room/Room.module.css';
import { detectTargetWordInSentence } from '../utils/pairSessionUtils';
import type { PracticeWord } from '../utils/practiceExercises';
import { Problem } from './Problem';
import { SentenceReview } from './SentenceReview';
import { useNewTask } from './useNewTask';
import { WordBars } from './WordBars';
import styles from './Workspace.module.css';

interface Props {
    word: PracticeWord;
    index: number;
    learningLanguage: string;
    fluentLanguage: string;
    playingItemId: number | null;
    onPlay: (text: string, id: number) => void;
    onAnswer: (isCorrect: boolean) => void;
    onNext: () => void;
}

/** One's own sentence with one word (Spec 216). */
export function SentenceTask({ word, index, learningLanguage, fluentLanguage, playingItemId, onPlay, onAnswer, onNext }: Props) {
    const intl = useIntl();
    const field = useRef<HTMLTextAreaElement>(null);
    /** Answers about an earlier word are dropped. */
    const generation = useRef(0);
    const [sentence, setSentence] = useState('');
    const [isEvaluating, setIsEvaluating] = useState(false);
    const [checked, setChecked] = useState<{ sentence: string; result: EvaluateSentenceResult } | null>(null);
    const [failed, setFailed] = useState(false);
    const cards = useMemo(() => [{
        id: index, highlightedText: word.word, translatedText: word.translation || null, definition: word.definition || null,
        context: word.context || null, note: null, transcription: null,
    }], [word, index]);
    useNewTask(cards, useCallback(() => {
        generation.current++;
        setSentence('');
        setIsEvaluating(false);
        setChecked(null);
        setFailed(false);
    }, []));

    const trimmed = sentence.trim();
    const isFresh = checked !== null && checked.sentence === trimmed;
    const isApproved = isFresh && checked.result.is_correct;
    const canCheck = Boolean(trimmed) && !isEvaluating && !isFresh;

    const evaluate = async () => {
        if (!canCheck) return;
        const attempt = generation.current;
        setIsEvaluating(true);
        setFailed(false);
        try {
            const result = await DictionaryService.evaluateSentence(
                word.word, word.translation || word.definition || '', trimmed, learningLanguage, fluentLanguage
            );
            if (attempt !== generation.current) return;
            setChecked({ sentence: trimmed, result });
            onAnswer(result.is_correct);
        } catch (err) {
            if (attempt !== generation.current) return;
            console.error('Sentence evaluation failed:', err);
            setFailed(true);
        } finally {
            if (attempt === generation.current) setIsEvaluating(false);
        }
    };

    return (
        <>
            <div className={styles.workspace}>
                <WordBars cards={cards} busy={isEvaluating} playingItemId={playingItemId} onPlay={onPlay}
                    markOf={() => {
                        const done = detectTargetWordInSentence(sentence, word.word);
                        return {
                            done,
                            text: done
                                ? intl.formatMessage({ id: 'flashcards.pair.included', defaultMessage: 'Included' })
                                : intl.formatMessage({ id: 'flashcards.pair.required', defaultMessage: 'Use in sentence' }),
                        };
                    }} />
                <section>
                    <div className={styles.task}>
                        <label htmlFor="practice-sentence" className={styles.label}>
                            {intl.formatMessage({ id: 'flashcards.pair.promptOne', defaultMessage: 'Write one sentence using this word' })}
                        </label>
                        <span className={styles.shortcut}>
                            {intl.formatMessage({ id: 'flashcards.pair.shortcutHint', defaultMessage: 'Ctrl/Cmd + Enter to check' })}
                        </span>
                    </div>
                    <div className={styles.sheet}>
                        <textarea ref={field} id="practice-sentence" className={styles.sentence} rows={2} value={sentence} readOnly={isEvaluating}
                            onChange={e => { setSentence(e.target.value); setFailed(false); }}
                            onKeyDown={e => {
                                if (!(e.metaKey || e.ctrlKey) || e.key !== 'Enter') return;
                                e.preventDefault();
                                void evaluate();
                            }}
                            placeholder={intl.formatMessage({ id: 'flashcards.pair.placeholderOne', defaultMessage: 'Write a natural sentence using "{first}"...' }, { first: word.word })} />
                    </div>
                    {failed && (
                        <Problem>{intl.formatMessage({ id: 'flashcards.pair.errorFallback', defaultMessage: 'Could not reach AI evaluator. Please try again.' })}</Problem>
                    )}
                </section>
                {checked && <SentenceReview review={checked.result} sentence={checked.sentence} playingItemId={playingItemId} onPlay={onPlay} />}
            </div>

            <div className={room.bar}>
                {checked && !isApproved && (
                    <button type="button" className={room.forgot} onClick={onNext} disabled={isEvaluating}>
                        <span>{intl.formatMessage({ id: 'practice.continue', defaultMessage: 'Continue' })}</span>
                    </button>
                )}
                {isApproved ? (
                    <button type="button" className={room.strong} onClick={onNext}>
                        <span>{intl.formatMessage({ id: 'practice.continue', defaultMessage: 'Continue' })}</span>
                        <ArrowRight size={24} aria-hidden="true" />
                    </button>
                ) : isFresh ? (
                    <button type="button" className={room.strong} onClick={() => field.current?.focus()}>
                        <span>{intl.formatMessage({ id: 'flashcards.pair.editSentence', defaultMessage: 'Edit & re-check' })}</span>
                    </button>
                ) : (
                    <button type="button" className={room.strong} onClick={() => void evaluate()} disabled={!canCheck}>
                        <span>
                            {isEvaluating
                                ? intl.formatMessage({ id: 'flashcards.pair.checking', defaultMessage: 'Checking...' })
                                : intl.formatMessage({ id: 'flashcards.pair.checkAI', defaultMessage: 'Check with AI' })}
                        </span>
                    </button>
                )}
            </div>
        </>
    );
}

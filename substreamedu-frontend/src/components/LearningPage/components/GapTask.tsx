import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useIntl } from 'react-intl';
import { ArrowRight, Check, Volume2, X } from 'lucide-react';
import type { PracticeExercise } from '../../../services/DictionaryService';
import { translateKnown } from '../../../locales/knownMessages';
import { prefersReducedMotion } from '../../PhraseStage/usePhraseStage';
import { SideText, SolidTone, TurningSolid } from '../../shared/TurningSolid';
import room from '../room/Room.module.css';
import { aroundGap, isAccepted } from '../utils/practiceExercises';
import styles from './Workspace.module.css';

interface Props {
    exercise: PracticeExercise;
    index: number;
    isPlaying: boolean;
    onPlay: (word: string) => void;
    /** The learner has begun to answer, so the exercise must not change any more. */
    onTouched: () => void;
    onAnswer: (isCorrect: boolean) => void;
    onNext: () => void;
}

/** A sentence with a gap (Spec 216): the gap is a bar that takes the answer and turns to the right word. */
export function GapTask({ exercise, index, isPlaying, onPlay, onTouched, onAnswer, onNext }: Props) {
    const intl = useIntl();
    const [byChoice, setByChoice] = useState(false);
    const [task, setTask] = useState(index);
    const [answer, setAnswer] = useState('');
    const [checked, setChecked] = useState(false);
    const [showHint, setShowHint] = useState(false);
    const input = useRef<HTMLInputElement>(null);
    const verdict = useRef<HTMLElement>(null);
    if (task !== index) {
        setTask(index);
        setAnswer('');
        setChecked(false);
        setShowHint(false);
    }

    const focusInput = useCallback(() => {
        // On a phone the keyboard would cover the sentence before it is read.
        if (window.matchMedia?.('(pointer: fine)')?.matches) input.current?.focus({ preventScroll: true });
    }, []);
    useEffect(focusInput, [index, byChoice, focusInput]);
    useEffect(() => {
        if (checked) verdict.current?.scrollIntoView?.({ block: 'nearest', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
    }, [checked]);

    const target = exercise.target_word;
    const isCorrect = checked && isAccepted(answer, exercise);
    const [before, after] = aroundGap(exercise);
    const give = (value: string) => { setAnswer(value); onTouched(); };
    const submit = () => {
        if (checked) { onNext(); return; }
        if (!answer.trim()) return;
        setChecked(true);
        onAnswer(isAccepted(answer, exercise));
    };
    const toneOf = (option: string): SolidTone => {
        if (checked && isAccepted(option, exercise)) return 'done';
        return option === answer ? 'translation' : 'word';
    };
    const isPhrase = target.trim().includes(' ');

    return (
        <>
            <div className={styles.workspace}>
                <h2 className={styles.label}>{intl.formatMessage({ id: 'practice.fillBlank', defaultMessage: 'Fill the Blank' })}</h2>
                <div className={styles.prompt} lang="en">
                    {before}
                    <span className={styles.gap} data-solids>
                        <TurningSolid face={{
                            key: `${index}:${checked}`,
                            tone: checked ? 'done' : 'word',
                            content: <span className={styles.gapSide}><SideText text={(checked ? target : answer) || '\u00a0'} largest={44} /></span>,
                        }} />
                    </span>
                    {after}
                </div>

                {byChoice ? (
                    <div className={styles.options} role="group" aria-label={intl.formatMessage({ id: 'practice.typeLabel', defaultMessage: 'Type the missing word or phrase' })}>
                        {exercise.options?.map((option, place) => {
                            const tone = toneOf(option);
                            return (
                                // By place: the same bar rolls to the option of the next sentence.
                                <div key={place} className={styles.option} data-solids>
                                    <TurningSolid face={{
                                        key: `${index}:${option}:${tone}`,
                                        tone,
                                        content: (
                                            <div className={styles.side}>
                                                <SideText text={option} lang="en" largest={34} />
                                                <button type="button" className={styles.press} aria-label={option} aria-pressed={option === answer}
                                                    disabled={checked} onClick={() => give(option)} />
                                            </div>
                                        ),
                                    }} />
                                </div>
                            );
                        })}
                    </div>
                ) : (
                    <div className={styles.sheet}>
                        <input ref={input} type="text" className={styles.sentence} value={answer} readOnly={checked} lang="en"
                            autoComplete="off" autoCapitalize="none" spellCheck={false}
                            onChange={e => give(e.target.value)}
                            onKeyDown={e => {
                                if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
                                e.preventDefault();
                                submit();
                            }}
                            placeholder={intl.formatMessage({ id: 'practice.typePlaceholder', defaultMessage: 'Type the missing word...' })}
                            aria-label={intl.formatMessage({ id: 'practice.typeLabel', defaultMessage: 'Type the missing word or phrase' })} />
                    </div>
                )}

                {!checked ? (
                    <div>
                        <div className={styles.links}>
                            {exercise.hint && (
                                <button type="button" className={styles.textButton} aria-expanded={showHint} onClick={() => setShowHint(shown => !shown)}>
                                    {showHint
                                        ? intl.formatMessage({ id: 'practice.hideHint', defaultMessage: 'Hide Hint' })
                                        : intl.formatMessage({ id: 'practice.showHint', defaultMessage: 'Show Meaning Hint' })}
                                </button>
                            )}
                            <button type="button" className={styles.textButton} onClick={() => { setAnswer(''); setByChoice(choice => !choice); }}>
                                {byChoice
                                    ? intl.formatMessage({ id: 'practice.switchToTyping', defaultMessage: 'Switch to Typing' })
                                    : intl.formatMessage({ id: 'practice.switchToOptions', defaultMessage: 'Switch to Options' })}
                            </button>
                        </div>
                        {showHint && exercise.hint && (
                            <p className={styles.feedback}>
                                <strong>{translateKnown(intl, exercise.hint)}</strong>
                                {!byChoice && ` (${isPhrase
                                    ? intl.formatMessage({ id: 'practice.wordCount', defaultMessage: '{count, plural, one {# word} other {# words}}' }, { count: target.trim().split(/\s+/).length })
                                    : intl.formatMessage({ id: 'practice.letterCount', defaultMessage: '{count, plural, one {# letter} other {# letters}}' }, { count: target.trim().length })})`}
                            </p>
                        )}
                    </div>
                ) : (
                    <section ref={verdict} className={styles.review} role="status">
                        <h3 className={styles.verdict}>
                            {isCorrect ? <Check aria-hidden="true" /> : <X aria-hidden="true" />}
                            {isCorrect
                                ? intl.formatMessage({ id: 'practice.exactMatch', defaultMessage: 'Excellent! Exact match.' })
                                : intl.formatMessage({ id: 'practice.correctAnswer', defaultMessage: 'Correct answer: "{word}"' }, { word: target })}
                        </h3>
                        <div className={styles.known}>
                            <button type="button" className={styles.listen} disabled={isPlaying} onClick={() => onPlay(target)}
                                aria-label={intl.formatMessage({ id: 'flashcards.pair.listen', defaultMessage: 'Listen to {word}' }, { word: target })}>
                                <Volume2 size={26} aria-hidden="true" />
                            </button>
                            {exercise.hint && <span>{translateKnown(intl, exercise.hint)}</span>}
                        </div>
                        {exercise.explanation && exercise.explanation !== exercise.hint && <p className={styles.feedback}>{exercise.explanation}</p>}
                    </section>
                )}
            </div>

            <div className={room.bar}>
                <button type="button" className={room.strong} onClick={submit} disabled={!checked && !answer.trim()}>
                    <span>
                        {checked
                            ? intl.formatMessage({ id: 'practice.continue', defaultMessage: 'Continue' })
                            : intl.formatMessage({ id: 'practice.check', defaultMessage: 'Check' })}
                    </span>
                    {checked && <ArrowRight size={24} aria-hidden="true" />}
                </button>
            </div>
        </>
    );
}

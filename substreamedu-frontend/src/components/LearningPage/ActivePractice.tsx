import React, { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useIntl } from 'react-intl';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { DictionaryService, PracticeExercise } from '../../services/DictionaryService';
import { LanguageContext } from '../LanguageContext';
import { useTTS } from '../../hooks/useTTS';
import { nativeLanguage } from '../../utils/ukraine';
import { TurningSolid } from '../shared/TurningSolid';
import { SegmentedControl } from '../ui/SegmentedControl';
import { GapTask } from './components/GapTask';
import { PracticeToolbar } from './components/PracticeToolbar';
import { SentenceTask } from './components/SentenceTask';
import { PlainRoom } from './room/PlainRoom';
import room from './room/Room.module.css';
import { createRoomPlan } from './room/room.logic';
import { localExercises, mergeExercises, PracticeWord, readWords } from './utils/practiceExercises';
import styles from './components/Workspace.module.css';

interface ActivePracticeProps {
    /** At least one word. */
    words: PracticeWord[];
    onBackToFlashcards: () => void;
}

type PracticeMode = 'gap_fill' | 'sentence_builder';

/** Exercises with the words of the finished session (Spec 216). */
export const ActivePractice: React.FC<ActivePracticeProps> = ({ words: given, onBackToFlashcards }) => {
    const intl = useIntl();
    const { learningLanguage, fluentLanguage } = useContext(LanguageContext);
    const { play, playingItemId } = useTTS();
    const language = learningLanguage || 'en';
    const [words] = useState(() => readWords(given));
    const [exercises, setExercises] = useState<PracticeExercise[]>(() => localExercises(words));
    const [roomOf] = useState(createRoomPlan);
    const [mode, setMode] = useState<PracticeMode>('gap_fill');
    const [index, setIndex] = useState(0);
    const [solved, setSolved] = useState<ReadonlySet<number>>(new Set());
    const [streak, setStreak] = useState(0);
    const [isCompleted, setIsCompleted] = useState(false);
    /** The first exercise that may still be replaced by a better one. */
    const untouched = useRef(0);

    useEffect(() => {
        let isCurrent = true;
        DictionaryService.generatePracticeExercises(
            words.map(({ word, translation, definition, context }) => ({ word, meaning: translation || definition || '', context: context || '' })),
            language,
            nativeLanguage(fluentLanguage)
        ).then(response => {
            if (isCurrent && response?.exercises?.length) {
                setExercises(current => mergeExercises(current, response.exercises, untouched.current));
            }
        }).catch(err => {
            console.log('Using the exercises made from the cards:', err);
        });
        return () => { isCurrent = false; };
    }, [words, language, fluentLanguage]);

    const goTo = (next: number) => {
        untouched.current = Math.max(untouched.current, next);
        setIndex(next);
        document.documentElement.scrollTop = 0;
    };
    const handleNext = () => {
        if (index < exercises.length - 1) goTo(index + 1);
        else setIsCompleted(true);
    };
    const handleAnswer = (isCorrect: boolean) => {
        setStreak(count => (isCorrect ? count + 1 : 0));
        if (isCorrect) setSolved(known => new Set(known).add(index));
    };
    const handleTouched = useCallback(() => { untouched.current = Math.max(untouched.current, index + 1); }, [index]);
    const handlePlay = (text: string, id: number) => { void play(text, id, language); };
    const handleRestart = () => {
        setSolved(new Set());
        setStreak(0);
        setIsCompleted(false);
        goTo(0);
    };

    const back = intl.formatMessage({ id: 'practice.backToFlashcards', defaultMessage: 'Back to SRS Cards' });

    if (isCompleted) {
        const stats = [
            { value: `${exercises.length}`, label: intl.formatMessage({ id: 'practice.wordsPracticed', defaultMessage: 'Words Practiced' }) },
            { value: `${solved.size}`, label: intl.formatMessage({ id: 'practice.correctCount', defaultMessage: 'Correct Responses' }) },
            { value: `${Math.round((solved.size / exercises.length) * 100)}%`, label: intl.formatMessage({ id: 'practice.accuracy', defaultMessage: 'Accuracy' }) },
        ];
        return (
            <PlainRoom room="video" center>
                <h1 className={room.title}>{intl.formatMessage({ id: 'practice.completedTitle', defaultMessage: 'Active Practice Complete!' })}</h1>
                <p className={room.lead}>{intl.formatMessage({ id: 'practice.completedDesc', defaultMessage: 'You actively applied your vocabulary in real contexts.' })}</p>
                <ul className={styles.stats}>
                    {stats.map(({ value, label }) => (
                        <li key={label}>
                            <div className={styles.solid}>
                                <TurningSolid face={{ key: value, tone: 'word', content: <div className={styles.side}>{value}</div> }} />
                            </div>
                            <p>{label}</p>
                        </li>
                    ))}
                </ul>
                <div className={room.actions}>
                    <button type="button" className={room.boxButton} onClick={onBackToFlashcards}>{back}</button>
                    <button type="button" className={room.lineButton} onClick={handleRestart}>
                        {intl.formatMessage({ id: 'practice.restart', defaultMessage: 'Practice Again' })}
                    </button>
                </div>
            </PlainRoom>
        );
    }

    return (
        <PlainRoom room={roomOf(index)} docked>
            <PracticeToolbar exitLabel={back} onExit={onBackToFlashcards}>
                <SegmentedControl
                    options={[
                        { value: 'gap_fill', label: intl.formatMessage({ id: 'practice.modeCloze', defaultMessage: 'Contextual Cloze' }) },
                        { value: 'sentence_builder', label: intl.formatMessage({ id: 'practice.modeBuilder', defaultMessage: 'AI Sentence Builder' }) },
                    ]}
                    value={mode}
                    onChange={setMode}
                    ariaLabel={intl.formatMessage({ id: 'flashcards.mode.label', defaultMessage: 'Study mode' })}
                    roleMode="group"
                    variant="light"
                    size="sm"
                    className={styles.modes}
                />
                <div className={styles.steps}>
                    {streak > 1 && <span>{intl.formatMessage({ id: 'practice.streak', defaultMessage: '{count} Streak!' }, { count: streak })}</span>}
                    <button type="button" onClick={() => goTo(index - 1)} disabled={index === 0}
                        aria-label={intl.formatMessage({ id: 'practice.previousWord', defaultMessage: 'Previous Word' })}>
                        <ChevronLeft size={24} aria-hidden="true" />
                    </button>
                    <span>{index + 1} / {exercises.length}</span>
                    <button type="button" onClick={() => goTo(index + 1)} disabled={index === exercises.length - 1}
                        aria-label={intl.formatMessage({ id: 'practice.nextWord', defaultMessage: 'Next Word' })}>
                        <ChevronRight size={24} aria-hidden="true" />
                    </button>
                </div>
            </PracticeToolbar>
            {mode === 'gap_fill' ? (
                <GapTask exercise={exercises[index]} index={index} isPlaying={playingItemId === index}
                    onPlay={word => handlePlay(word, index)} onTouched={handleTouched} onAnswer={handleAnswer} onNext={handleNext} />
            ) : (
                <SentenceTask word={words[index]} index={index} learningLanguage={language} fluentLanguage={fluentLanguage}
                    playingItemId={playingItemId} onPlay={handlePlay} onAnswer={handleAnswer} onNext={handleNext} />
            )}
        </PlainRoom>
    );
};

export default ActivePractice;

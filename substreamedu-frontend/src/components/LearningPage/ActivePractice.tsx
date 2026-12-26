import React, { useState, useEffect, useRef, useCallback, useContext } from 'react';
import { useIntl } from 'react-intl';
import { translateKnown } from '../../locales/knownMessages';
import { detectTargetWordInSentence } from './utils/pairSessionUtils';
import { motion, AnimatePresence } from 'framer-motion';
import { Volume2, SlidersHorizontal, Check, X, ArrowRight, Lightbulb, RotateCcw, PenTool, Layers, BookOpen, Flame, ChevronLeft, ChevronRight } from 'lucide-react';
import { DictionaryService, PracticeExercise, EvaluateSentenceResult } from '../../services/DictionaryService';
import { LanguageContext } from '../LanguageContext';
import { useTTS } from '../../hooks/useTTS';
import styles from './ActivePractice.module.css';
import { nativeLanguage } from '../../utils/ukraine';

interface PracticeWord {
    word: string;
    translation?: string;
    definition?: string;
    context?: string;
}

interface ActivePracticeProps {
    initialWords?: PracticeWord[];
    onBackToFlashcards?: () => void;
}

type PracticeMode = 'gap_fill' | 'sentence_builder';

function shuffleArray<T>(array: T[]): T[] {
    const arr = [...array];
    for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
}

export const ActivePractice: React.FC<ActivePracticeProps> = ({
    initialWords,
    onBackToFlashcards
}) => {
    const intl = useIntl();
    const { learningLanguage, fluentLanguage } = useContext(LanguageContext);
    const { play: playTTS } = useTTS();

    const [practiceWords, setPracticeWords] = useState<PracticeWord[]>(initialWords || []);
    const [loadingWords, setLoadingWords] = useState(false);
    const [exercises, setExercises] = useState<PracticeExercise[]>([]);
    const [currentIndex, setCurrentIndex] = useState(0);
    const [activeMode, setActiveMode] = useState<PracticeMode>('gap_fill');

    // Gap fill state
    const [userAnswer, setUserAnswer] = useState('');
    const [selectedOption, setSelectedOption] = useState<string | null>(null);
    const [isAnswerChecked, setIsAnswerChecked] = useState(false);
    const [isAnswerCorrect, setIsAnswerCorrect] = useState(false);
    const [showHint, setShowHint] = useState(false);
    const [inputMode, setInputMode] = useState<'type' | 'options'>('type');

    // Sentence builder state
    const [userSentence, setUserSentence] = useState('');
    const [isEvaluating, setIsEvaluating] = useState(false);
    const [evalResult, setEvalResult] = useState<EvaluateSentenceResult | null>(null);

    // Stats
    const [correctCount, setCorrectCount] = useState(0);
    const [streak, setStreak] = useState(0);
    const [isCompleted, setIsCompleted] = useState(false);

    const inputRef = useRef<HTMLInputElement>(null);
    const currentIndexRef = useRef(currentIndex);
    currentIndexRef.current = currentIndex;
    const selectedOptionRef = useRef(selectedOption);
    selectedOptionRef.current = selectedOption;

    // 1. Load words if not provided
    useEffect(() => {
        if (initialWords && initialWords.length > 0) {
            setPracticeWords(initialWords);
            return;
        }

        setLoadingWords(true);
        DictionaryService.fetchDictionaryItemsByUser()
            .then(items => {
                if (Array.isArray(items) && items.length > 0) {
                    const mapped: PracticeWord[] = items.slice(0, 15).map(item => ({
                        word: item.highlightedText || '',
                        translation: item.translatedText || '',
                        definition: item.definition || '',
                        context: item.context || ''
                    })).filter(w => w.word.trim().length > 0);
                    setPracticeWords(mapped);
                }
            })
            .catch(err => {
                console.error("Failed to load user dictionary for practice:", err);
            })
            .finally(() => {
                setLoadingWords(false);
            });
    }, [initialWords]);

    // 2. Generate exercises whenever practiceWords changes
    useEffect(() => {
        if (practiceWords.length === 0) return;

        // Instant algorithmic cloze generation for instant UI readiness
        const initialExercises: PracticeExercise[] = practiceWords.map((item, idx) => {
            const target = item.word.trim();
            const ctxText = (item.context || '').trim();
            let prompt = `She decided to ______ before making a final choice.`;
            let before = 'She decided to ';
            let after = ' before making a final choice.';

            if (ctxText && ctxText.toLowerCase().includes(target.toLowerCase())) {
                const targetIdx = ctxText.toLowerCase().indexOf(target.toLowerCase());
                before = ctxText.slice(0, targetIdx);
                after = ctxText.slice(targetIdx + target.length);
                prompt = `${before}______${after}`;
            }

            // Distractors: prioritize words of similar structure/length to avoid giveaways
            const targetWordCount = target.trim().split(/\s+/).length;
            const otherWords = practiceWords
                .map(w => w.word.trim())
                .filter(w => w && w.toLowerCase() !== target.toLowerCase());

            const sameCountWords = otherWords.filter(w => w.split(/\s+/).length === targetWordCount);
            const diffCountWords = otherWords.filter(w => w.split(/\s+/).length !== targetWordCount);
            const sortedOtherWords = [...sameCountWords, ...diffCountWords];

            const options = [target];
            for (const ow of sortedOtherWords) {
                if (options.length < 4) options.push(ow);
            }

            const singleWordDistractors = ['consider', 'resolve', 'approach', 'maintain', 'indicate', 'evaluate'];
            const multiWordDistractors = ['take over', 'look after', 'run into', 'set up', 'stand by', 'figure out'];
            const defaultDistractors = targetWordCount > 1 ? multiWordDistractors : singleWordDistractors;

            for (const d of defaultDistractors) {
                if (options.length >= 4) break;
                if (!options.includes(d) && d !== target) options.push(d);
            }

            // Shuffle options using Fisher-Yates so correct answer is randomly distributed
            const shuffledOptions = shuffleArray(options);

            return {
                id: `ex_${idx + 1}`,
                type: 'gap_fill',
                target_word: target,
                prompt,
                sentence_before: before,
                sentence_after: after,
                hint: item.translation || item.definition || 'Target word',
                options: shuffledOptions,
                accepted_answers: [target, target.toLowerCase()],
                explanation: item.definition || ''
            };
        });

        setExercises(initialExercises);
        setCurrentIndex(0);
        setIsCompleted(false);

        // Enhance with server-side AI exercises asynchronously
        const apiPayload = practiceWords.map(w => ({
            word: w.word,
            meaning: w.translation || w.definition || '',
            context: w.context || ''
        }));

        DictionaryService.generatePracticeExercises(
            apiPayload,
            learningLanguage || 'en',
            nativeLanguage(fluentLanguage)
        )?.then(resp => {
            if (resp && resp.exercises && resp.exercises.length > 0) {
                const aiMap = new Map(
                    resp.exercises.map(e => {
                        let opts = e.options ? [...e.options] : [];
                        const targetLower = e.target_word.trim().toLowerCase();
                        const hasTarget = opts.some(
                            opt => opt.trim().toLowerCase() === targetLower
                        );
                        if (!hasTarget && e.target_word) {
                            opts = [e.target_word, ...opts.slice(0, 3)];
                        }
                        const seen = new Set<string>();
                        const uniqueOpts: string[] = [];
                        for (const opt of opts) {
                            const l = opt.trim().toLowerCase();
                            if (!seen.has(l)) {
                                seen.add(l);
                                uniqueOpts.push(opt);
                            }
                        }
                        return [
                            targetLower,
                            {
                                ...e,
                                options: shuffleArray(uniqueOpts)
                            }
                        ];
                    })
                );
                setExercises(prev => prev.map((ex, idx) => {
                    const aiEx = aiMap.get(ex.target_word.toLowerCase().trim());
                    if (!aiEx) return ex;
                    // Keep card stable if user has already progressed past it or is typing in it
                    if (idx < currentIndexRef.current) return ex;
                    if (idx === currentIndexRef.current && (inputRef.current?.value || selectedOptionRef.current)) {
                        return ex;
                    }
                    return aiEx;
                }));
            }
        })?.catch(err => {
            // Silently fall back to algorithmic exercises already set
            console.log("Using algorithmic exercises (AI generator skipped):", err);
        });
    }, [practiceWords, learningLanguage, fluentLanguage]);

    // Reset input state when moving to next exercise
    const resetCardState = useCallback(() => {
        setUserAnswer('');
        setSelectedOption(null);
        setIsAnswerChecked(false);
        setIsAnswerCorrect(false);
        setShowHint(false);
        setUserSentence('');
        setEvalResult(null);
        setIsEvaluating(false);

        setTimeout(() => {
            if (inputRef.current) {
                inputRef.current.focus();
            }
        }, 100);
    }, []);

    const currentExercise = exercises[currentIndex];
    const currentWordItem = practiceWords[currentIndex];

    // Gap Fill Checking
    const handleCheckGapFill = useCallback(() => {
        if (!currentExercise || isAnswerChecked) return;

        const cleanUser = (selectedOption || userAnswer).trim().toLowerCase();
        if (!cleanUser) return;

        const accepted = currentExercise.accepted_answers.map(a => a.trim().toLowerCase());
        const isCorrect = accepted.some(ans => cleanUser === ans || cleanUser.includes(ans) || ans.includes(cleanUser));

        setIsAnswerCorrect(isCorrect);
        setIsAnswerChecked(true);

        if (isCorrect) {
            setCorrectCount(prev => prev + 1);
            setStreak(prev => prev + 1);
        } else {
            setStreak(0);
        }
    }, [currentExercise, isAnswerChecked, selectedOption, userAnswer]);

    // Sentence Builder Evaluation
    const handleEvaluateSentence = useCallback(async () => {
        if (!currentWordItem || !userSentence.trim() || isEvaluating) return;

        setIsEvaluating(true);
        try {
            const res = await DictionaryService.evaluateSentence(
                currentWordItem.word,
                currentWordItem.translation || currentWordItem.definition || '',
                userSentence.trim(),
                learningLanguage || 'en',
                fluentLanguage
            );
            setEvalResult(res);
            if (res && res.is_correct) {
                setCorrectCount(prev => prev + 1);
                setStreak(prev => prev + 1);
            }
        } catch (err) {
            console.error("Sentence evaluation failed:", err);
            // Fallback client-side check
            const hasWord = detectTargetWordInSentence(userSentence, currentWordItem.word);
            setEvalResult({
                is_correct: hasWord,
                status: hasWord ? 'natural' : 'minor_issues',
                feedback: hasWord
                    ? intl.formatMessage({ id: 'practice.fallbackGood', defaultMessage: 'Great job! Your sentence includes "{word}".' }, { word: currentWordItem.word })
                    : intl.formatMessage({ id: 'practice.fallbackMissing', defaultMessage: 'Make sure your sentence clearly contains the target word "{word}".' }, { word: currentWordItem.word }),
                improved_version: userSentence
            });
        } finally {
            setIsEvaluating(false);
        }
    }, [currentWordItem, userSentence, isEvaluating, learningLanguage, fluentLanguage, intl]);

    const handleNext = useCallback(() => {
        if (currentIndex < exercises.length - 1) {
            setCurrentIndex(prev => prev + 1);
            resetCardState();
        } else {
            setIsCompleted(true);
        }
    }, [currentIndex, exercises.length, resetCardState]);

    const handlePrev = useCallback(() => {
        if (currentIndex > 0) {
            setCurrentIndex(prev => prev - 1);
            resetCardState();
            setIsCompleted(false);
        }
    }, [currentIndex, resetCardState]);

    const handleKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            if (!isAnswerChecked) {
                handleCheckGapFill();
            } else {
                handleNext();
            }
        }
    };

    const handleRestart = () => {
        setCurrentIndex(0);
        setCorrectCount(0);
        setStreak(0);
        setIsCompleted(false);
        resetCardState();
    };

    const progressPct = exercises.length > 0 ? ((currentIndex) / exercises.length) * 100 : 0;

    // --- Loading State ---
    if (loadingWords) {
        return (
            <div className={styles.container}>
                <div className={styles.exerciseCard} style={{ textAlign: 'center', padding: '3rem' }}>
                    <SlidersHorizontal className="animate-spin text-amber-300 mx-auto mb-4" size={32} />
                    <p style={{ color: 'var(--color-body)' }}>
                        {intl.formatMessage({ id: 'practice.loading', defaultMessage: 'Loading vocabulary exercises...' })}
                    </p>
                </div>
            </div>
        );
    }

    // --- Empty State ---
    if (!loadingWords && exercises.length === 0) {
        return (
            <div className={styles.container}>
                <div className={styles.completionContainer}>
                    <div className={styles.completionIcon} style={{ background: 'var(--color-accent-soft)', color: 'var(--color-accent)' }}>
                        <BookOpen size={32} />
                    </div>
                    <h2 className={styles.completionTitle}>
                        {intl.formatMessage({ id: 'practice.noWordsTitle', defaultMessage: 'No words to practice yet' })}
                    </h2>
                    <p className={styles.completionSubtitle}>
                        {intl.formatMessage({ id: 'practice.noWordsDesc', defaultMessage: 'Watch videos or review cards in the dictionary to build your practice list.' })}
                    </p>
                    {onBackToFlashcards && (
                        <button onClick={onBackToFlashcards} className={styles.submitButton}>
                            <span>{intl.formatMessage({ id: 'practice.goToFlashcards', defaultMessage: 'Go to Flashcards' })}</span>
                        </button>
                    )}
                </div>
            </div>
        );
    }

    // --- Completed State ---
    if (isCompleted) {
        const accuracy = exercises.length > 0 ? Math.round((correctCount / exercises.length) * 100) : 100;
        return (
            <div className={styles.container}>
                <motion.div
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className={styles.completionContainer}
                >
                    <div className={styles.completionIcon}>
                        <Check size={36} />
                    </div>
                    <h2 className={styles.completionTitle}>
                        {intl.formatMessage({ id: 'practice.completedTitle', defaultMessage: 'Active Practice Complete!' })}
                    </h2>
                    <p className={styles.completionSubtitle}>
                        {intl.formatMessage({ id: 'practice.completedDesc', defaultMessage: 'You actively applied your vocabulary in real contexts.' })}
                    </p>

                    <div className={styles.statsGrid}>
                        <div className={styles.statCard}>
                            <div className={styles.statVal}>{exercises.length}</div>
                            <div className={styles.statLabel}>{intl.formatMessage({ id: 'practice.wordsPracticed', defaultMessage: 'Words Practiced' })}</div>
                        </div>
                        <div className={styles.statCard}>
                            <div className={styles.statVal}>{accuracy}%</div>
                            <div className={styles.statLabel}>{intl.formatMessage({ id: 'practice.accuracy', defaultMessage: 'Accuracy' })}</div>
                        </div>
                        <div className={styles.statCard}>
                            <div className={styles.statVal}>{correctCount}</div>
                            <div className={styles.statLabel}>{intl.formatMessage({ id: 'practice.correctCount', defaultMessage: 'Correct Responses' })}</div>
                        </div>
                    </div>

                    <div className={styles.completionActions}>
                        <button onClick={handleRestart} className={styles.secondaryButton}>
                            <RotateCcw size={16} />
                            <span>{intl.formatMessage({ id: 'practice.restart', defaultMessage: 'Practice Again' })}</span>
                        </button>
                        {onBackToFlashcards && (
                            <button onClick={onBackToFlashcards} className={styles.submitButton}>
                                <span>{intl.formatMessage({ id: 'practice.backToFlashcards', defaultMessage: 'Back to SRS Cards' })}</span>
                                <ArrowRight size={16} />
                            </button>
                        )}
                    </div>
                </motion.div>
            </div>
        );
    }

    return (
        <div className={styles.container}>
            <div className={styles.projectorBeam} aria-hidden="true" />
            <div className={styles.filmVignette} aria-hidden="true" />
            <div className={styles.filmGrain} aria-hidden="true" />
            {/* Mode Switcher */}
            <div className={styles.modeNav}>
                <button
                    onClick={() => { setActiveMode('gap_fill'); resetCardState(); }}
                    className={`${styles.modeTab} ${activeMode === 'gap_fill' ? styles.modeTabActive : ''}`}
                >
                    <Layers size={15} />
                    <span>{intl.formatMessage({ id: 'practice.modeCloze', defaultMessage: 'Contextual Cloze' })}</span>
                </button>
                <button
                    onClick={() => { setActiveMode('sentence_builder'); resetCardState(); }}
                    className={`${styles.modeTab} ${activeMode === 'sentence_builder' ? styles.modeTabActive : ''}`}
                >
                    <PenTool size={15} />
                    <span>{intl.formatMessage({ id: 'practice.modeBuilder', defaultMessage: 'AI Sentence Builder' })}</span>
                </button>
            </div>

            {/* Progress Header */}
            <div className={styles.progressRow}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <button 
                        onClick={handlePrev} 
                        disabled={currentIndex === 0}
                        className={styles.navArrow}
                        data-tip={intl.formatMessage({ id: 'practice.previousWord', defaultMessage: 'Previous Word' })}
                            aria-label={intl.formatMessage({ id: 'practice.previousWord', defaultMessage: 'Previous Word' })}
                    >
                        <ChevronLeft size={16} />
                    </button>
                    <div className={styles.counterBadge}>
                        <span>{currentIndex + 1}</span> / <span>{exercises.length}</span>
                    </div>
                    <button 
                        onClick={handleNext} 
                        disabled={currentIndex === exercises.length - 1}
                        className={styles.navArrow}
                        data-tip={intl.formatMessage({ id: 'practice.nextWord', defaultMessage: 'Next Word' })}
                            aria-label={intl.formatMessage({ id: 'practice.nextWord', defaultMessage: 'Next Word' })}
                    >
                        <ChevronRight size={16} />
                    </button>
                </div>
                {streak > 1 && (
                    <div className={styles.streakBadge}>
                        <Flame size={15} />
                        <span>{intl.formatMessage({ id: 'practice.streak', defaultMessage: '{count} Streak!' }, { count: streak })}</span>
                    </div>
                )}
            </div>

            <div className={styles.progressBarBg}>
                <div className={styles.progressBarFill} style={{ width: `${progressPct}%` }} />
            </div>

            {/* Main Interactive Card */}
            <AnimatePresence mode="wait">
                <motion.div
                    key={`${activeMode}_${currentIndex}`}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.2 }}
                    className={styles.exerciseCard}
                >
                    {/* Header: Word & Audio */}
                    <div className={styles.exerciseHeader}>
                        <div className={styles.typeBadge}>
                            {activeMode === 'gap_fill' ? intl.formatMessage({ id: 'practice.fillBlank', defaultMessage: 'Fill the Blank' }) : intl.formatMessage({ id: 'practice.produceSentence', defaultMessage: 'Produce a Sentence' })}
                        </div>

                        {activeMode === 'sentence_builder' ? (
                            <div className={styles.wordBadge}>
                                <span>{currentExercise?.target_word || currentWordItem?.word}</span>
                                <button
                                    onClick={() => playTTS(currentExercise?.target_word || currentWordItem?.word, currentIndex, learningLanguage || 'en')}
                                    className={styles.ttsButton}
                                    data-tip={intl.formatMessage({ id: 'common.listen', defaultMessage: 'Listen to pronunciation' })}
                                    aria-label={intl.formatMessage({ id: 'common.listen', defaultMessage: 'Listen to pronunciation' })}
                                >
                                    <Volume2 size={16} />
                                </button>
                            </div>
                        ) : isAnswerChecked ? (
                            <div className={styles.wordBadge}>
                                <span>{currentExercise?.target_word || currentWordItem?.word}</span>
                                <button
                                    onClick={() => playTTS(currentExercise?.target_word || currentWordItem?.word, currentIndex, learningLanguage || 'en')}
                                    className={styles.ttsButton}
                                    data-tip={intl.formatMessage({ id: 'common.listen', defaultMessage: 'Listen to pronunciation' })}
                                    aria-label={intl.formatMessage({ id: 'common.listen', defaultMessage: 'Listen to pronunciation' })}
                                >
                                    <Volume2 size={16} />
                                </button>
                            </div>
                        ) : null}
                    </div>

                    {/* GAP FILL MODE */}
                    {activeMode === 'gap_fill' && currentExercise && (
                        <>
                            {/* Sentence Prompt */}
                            <div className={styles.promptContainer}>
                                {currentExercise.sentence_before}
                                <span className={`${styles.clozeBlank} ${
                                    isAnswerChecked
                                        ? isAnswerCorrect ? styles.clozeBlankCorrect : styles.clozeBlankIncorrect
                                        : (userAnswer || selectedOption) ? styles.clozeBlankFilled : ''
                                }`}>
                                    {isAnswerChecked
                                        ? currentExercise.target_word
                                        : (selectedOption || userAnswer || '______')}
                                </span>
                                {currentExercise.sentence_after}
                            </div>

                            {/* Hint Toggle */}
                            <div className={styles.hintToggleRow}>
                                <button
                                    onClick={() => setShowHint(prev => !prev)}
                                    className={styles.hintButton}
                                >
                                    <Lightbulb size={13} />
                                    <span>{showHint ? intl.formatMessage({ id: 'practice.hideHint', defaultMessage: 'Hide Hint' }) : intl.formatMessage({ id: 'practice.showHint', defaultMessage: 'Show Meaning Hint' })}</span>
                                </button>
                                <button
                                    onClick={() => setInputMode(prev => prev === 'type' ? 'options' : 'type')}
                                    className={styles.hintButton}
                                    style={{ marginLeft: 'auto' }}
                                >
                                    <span>{inputMode === 'type' ? intl.formatMessage({ id: 'practice.switchToOptions', defaultMessage: 'Switch to Options' }) : intl.formatMessage({ id: 'practice.switchToTyping', defaultMessage: 'Switch to Typing' })}</span>
                                </button>
                            </div>

                            {showHint && currentExercise.hint && (
                                <div className={styles.hintText}>
                                    <span>
                                        <Lightbulb size={16} aria-hidden="true" style={{ display: 'inline', marginRight: 6, verticalAlign: 'text-bottom' }} />
                                        {translateKnown(intl, currentExercise.hint)}
                                    </span>
                                    {inputMode === 'type' && currentExercise.target_word && (
                                        <span style={{ marginLeft: '6px', opacity: 0.75 }}>
                                            ({currentExercise.target_word.includes(' ')
                                                ? intl.formatMessage({ id: 'practice.wordCount', defaultMessage: '{count, plural, one {# word} other {# words}}' }, { count: currentExercise.target_word.trim().split(/\s+/).length })
                                                : intl.formatMessage({ id: 'practice.letterCount', defaultMessage: '{count, plural, one {# letter} other {# letters}}' }, { count: currentExercise.target_word.length })})
                                        </span>
                                    )}
                                </div>
                            )}

                            {/* Input Form: Type vs Options */}
                            {!isAnswerChecked && (
                                <div className={styles.inputForm}>
                                    {inputMode === 'type' ? (
                                        <div className={styles.inputGroup}>
                                            <input
                                                ref={inputRef}
                                                type="text"
                                                value={userAnswer}
                                                onChange={e => setUserAnswer(e.target.value)}
                                                onKeyDown={handleKeyDown}
                                                placeholder={intl.formatMessage({ id: 'practice.typePlaceholder', defaultMessage: 'Type the missing word...' })}
                                                aria-label={intl.formatMessage({ id: 'practice.typeLabel', defaultMessage: 'Type the missing word or phrase' })}
                                                className={styles.textInput}
                                                autoFocus
                                            />
                                            <button
                                                onClick={handleCheckGapFill}
                                                disabled={!userAnswer.trim()}
                                                className={styles.submitButton}
                                            >
                                                <span>{intl.formatMessage({ id: 'practice.check', defaultMessage: 'Check' })}</span>
                                                <Check size={16} />
                                            </button>
                                        </div>
                                    ) : (
                                        <div className={styles.optionsGrid}>
                                            {currentExercise.options?.map((opt, i) => (
                                                <button
                                                    key={i}
                                                    onClick={() => setSelectedOption(opt)}
                                                    className={`${styles.optionChip} ${selectedOption === opt ? styles.modeTabActive : ''}`}
                                                >
                                                    <span>{opt}</span>
                                                </button>
                                            ))}
                                            <div style={{ gridColumn: '1 / -1', marginTop: '8px' }}>
                                                <button
                                                    onClick={handleCheckGapFill}
                                                    disabled={!selectedOption}
                                                    className={styles.submitButton}
                                                    style={{ width: '100%' }}
                                                >
                                                    <span>{intl.formatMessage({ id: 'practice.confirmSelection', defaultMessage: 'Confirm Selection' })}</span>
                                                </button>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* Feedback Block */}
                            {isAnswerChecked && (
                                <div className={`${styles.feedbackCard} ${isAnswerCorrect ? styles.feedbackCorrect : styles.feedbackIncorrect}`}>
                                    <div className={styles.feedbackHeader}>
                                        <div className={`${styles.feedbackTitle} ${isAnswerCorrect ? styles.feedbackTitleCorrect : styles.feedbackTitleIncorrect}`}>
                                            {isAnswerCorrect ? <Check size={18} /> : <X size={18} />}
                                            <span>{isAnswerCorrect ? intl.formatMessage({ id: 'practice.exactMatch', defaultMessage: 'Excellent! Exact match.' }) : intl.formatMessage({ id: 'practice.correctAnswer', defaultMessage: 'Correct answer: "{word}"' }, { word: currentExercise.target_word })}</span>
                                        </div>
                                    </div>
                                    {currentExercise.explanation && (
                                        <div className={styles.feedbackExplanation}>
                                            {currentExercise.explanation}
                                        </div>
                                    )}
                                    <button onClick={handleNext} className={styles.nextButton} autoFocus>
                                        <span>{intl.formatMessage({ id: 'practice.continue', defaultMessage: 'Continue' })}</span>
                                        <ArrowRight size={15} />
                                    </button>
                                </div>
                            )}
                        </>
                    )}

                    {/* SENTENCE BUILDER MODE */}
                    {activeMode === 'sentence_builder' && currentWordItem && (
                        <div className={styles.builderSection}>
                            <p style={{ fontSize: '15px', color: 'var(--color-ink)', lineHeight: '1.5' }}>
                                {intl.formatMessage({ id: 'practice.builderHint', defaultMessage: 'Compose an original sentence using "{word}". Our AI teacher will check your grammar, naturalness, and vocabulary usage in real time.' }, { word: currentWordItem.word })}
                            </p>

                            {currentWordItem.translation && (
                                <div style={{ fontSize: '13px', color: 'var(--color-body)', fontStyle: 'italic' }}>
                                    {intl.formatMessage({ id: 'practice.meaning', defaultMessage: 'Meaning: {meaning}' }, { meaning: [currentWordItem.translation, currentWordItem.definition].filter(Boolean).join(' • ') })}
                                </div>
                            )}

                            <textarea
                                value={userSentence}
                                onChange={e => setUserSentence(e.target.value)}
                                placeholder={intl.formatMessage({ id: 'practice.builderPlaceholder', defaultMessage: 'e.g. Write a sentence featuring "{word}"...' }, { word: currentWordItem.word })}
                                aria-label={intl.formatMessage({ id: 'practice.builderLabel', defaultMessage: 'Write a sentence' })}
                                className={styles.builderTextarea}
                                disabled={isEvaluating}
                            />

                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                <button
                                    onClick={handleEvaluateSentence}
                                    disabled={!userSentence.trim() || isEvaluating}
                                    className={styles.submitButton}
                                >
                                    {isEvaluating ? (
                                        <>
                                            <SlidersHorizontal className="animate-spin" size={16} />
                                            <span>{intl.formatMessage({ id: 'practice.evaluating', defaultMessage: 'Evaluating...' })}</span>
                                        </>
                                    ) : (
                                        <>
                                            <SlidersHorizontal size={16} />
                                            <span>{intl.formatMessage({ id: 'practice.checkAI', defaultMessage: 'Check with AI' })}</span>
                                        </>
                                    )}
                                </button>
                            </div>

                            {/* Evaluation Result Card */}
                            {evalResult && (
                                <div className={styles.evalCard}>
                                    <div className={styles.statusRow}>
                                        <span className={`${styles.statusPill} ${
                                            evalResult.status === 'native' ? styles.statusNative :
                                            evalResult.status === 'natural' ? styles.statusNatural :
                                            evalResult.status === 'minor_issues' ? styles.statusMinorIssues :
                                            styles.statusIncorrect
                                        }`}>
                                            {evalResult.status === 'native' ? intl.formatMessage({ id: 'flashcards.pair.statusNative', defaultMessage: 'Native' })
                                                : evalResult.status === 'natural' ? intl.formatMessage({ id: 'flashcards.pair.statusNatural', defaultMessage: 'Natural' })
                                                : evalResult.status === 'minor_issues' ? intl.formatMessage({ id: 'flashcards.pair.statusMinorIssues', defaultMessage: 'Needs polish' })
                                                : intl.formatMessage({ id: 'flashcards.pair.statusIncorrect', defaultMessage: 'Needs correction' })}
                                        </span>
                                    </div>
                                    <div className={styles.evalFeedback}>
                                        {evalResult.feedback}
                                    </div>
                                    {evalResult.improved_version && evalResult.improved_version !== userSentence && (
                                        <div className={styles.improvedBox}>
                                            <div className={styles.improvedLabel}>{intl.formatMessage({ id: 'practice.nativePolish', defaultMessage: 'Native Polish' })}</div>
                                            <div>"{evalResult.improved_version}"</div>
                                        </div>
                                    )}
                                    <button onClick={handleNext} className={styles.nextButton} style={{ marginTop: '10px' }}>
                                        <span>{intl.formatMessage({ id: 'practice.nextWord', defaultMessage: 'Next Word' })}</span>
                                        <ArrowRight size={15} />
                                    </button>
                                </div>
                            )}
                        </div>
                    )}
                </motion.div>
            </AnimatePresence>
        </div>
    );
};

export default ActivePractice;

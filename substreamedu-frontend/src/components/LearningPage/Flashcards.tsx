import React, { useState, useEffect, useRef, useCallback, useContext } from 'react';
import { createPortal } from 'react-dom';
import { useIntl } from 'react-intl';
import { useNavigate } from 'react-router-dom';

import RefreshCw from 'lucide-react/dist/esm/icons/refresh-cw';
import BookOpen from 'lucide-react/dist/esm/icons/book-open';
import Layout from 'lucide-react/dist/esm/icons/layout';
import Languages from 'lucide-react/dist/esm/icons/languages';
import Lightbulb from 'lucide-react/dist/esm/icons/sparkles';
import MessageSquare from 'lucide-react/dist/esm/icons/message-square';
import AlertCircle from 'lucide-react/dist/esm/icons/alert-circle';
import RotateCcw from 'lucide-react/dist/esm/icons/rotate-ccw';

import { DictionaryService } from '../../services/DictionaryService';
import { LanguageContext } from '../LanguageContext';
import { useTTS } from '../../hooks/useTTS';
import { SessionDialogue } from './components/SessionDialogue';
import { SceneReplay } from './components/SceneReplay';
import Flashcard from './Flashcard';
import { SwipeDeck, SwipeDeckHandle } from '../ui/SwipeDeck';
import { SegmentedControl } from '../ui/SegmentedControl';
import { SessionFilterBar } from './components/SessionFilterBar';
import { SentencePairWorkspace } from './components/SentencePairWorkspace';
import { VoiceRecallWorkspace } from './components/VoiceRecallWorkspace';
import { isVoiceRecallEnabled } from '../../constants/featureFlags';
import { useFlashcardsSession, DictionaryItem, Rating } from './hooks/useFlashcardsSession';
import { useFlashcardsKeyboard } from './hooks/useFlashcardsKeyboard';
import { highlightStoryText, decodeHtmlEntities } from './utils/storyHighlightUtils';
import { selectCardPair } from './utils/pairSessionUtils';
import styles from './Flashcards.module.css';
import { nativeLanguage } from '../../utils/ukraine';

export type { DictionaryItem, Rating };

export type StudyMode = 'swipe' | 'sentence_pair' | 'voice_recall';

export interface FlashcardsProps {
    onStartActivePractice?: (words: Array<{ word: string; translation?: string; definition?: string; context?: string }>) => void;
}

const FlashcardsGame: React.FC<FlashcardsProps> = ({ onStartActivePractice }) => {
    const intl = useIntl();
    const navigate = useNavigate();
    const { play: playTTS, playingItemId } = useTTS();
    const { learningLanguage, fluentLanguage } = useContext(LanguageContext);
    const swipeDeckRef = useRef<SwipeDeckHandle>(null);
    const [inDialogue, setInDialogue] = useState(false);
    const [studyMode, setStudyMode] = useState<StudyMode>('swipe');

    // 1. Session Domain Hook (Humble Object pattern)
    const {
        reviewWords,
        currentWord,
        currentIndex,
        revealLevel,
        loading,
        loadFailed,
        totalDictionarySize,
        initialCardsCount,
        goodIds,
        sessionTotal,
        ratingsCount,
        showCheckpoint,
        answeredIds,
        sessionWords,
        completionStage,
        filters,
        hasActiveFilters,
        sync,
        handleRating,
        handleBatchRating,
        revealNext,
        nextCard,
        prevCard,
        handleRefresh,
        handleFinishEarly,
        handleContinueCheckpoint,
        applyFilters,
        resetFilters,
        setCompletionStage,
        setRevealLevel,
    } = useFlashcardsSession();

    // 2. Keyboard Navigation Hook (disabled during sentence composition so typing never triggers card hotkeys)
    useFlashcardsKeyboard({
        enabled: !loadFailed && sync.status === 'idle' && studyMode === 'swipe' && !loading && !showCheckpoint && completionStage === 'learning',
        currentIndex,
        totalCards: reviewWords.length,
        revealLevel,
        currentCard: currentWord,
        isInFlight: sync.status !== 'idle',
        onPrevCard: prevCard,
        onNextCard: nextCard,
        onRevealNext: revealNext,
        onRateAgain: () => {
            swipeDeckRef.current?.fling(-1);
            handleRating('again');
        },
        onRateGood: () => {
            swipeDeckRef.current?.fling(1);
            handleRating('good');
        },
    });

    // 3. Audio & Gesture Auto-Unlock
    const [hasStarted, setHasStarted] = useState(false);
    useEffect(() => {
        if (hasStarted) return;
        const start = () => setHasStarted(true);
        window.addEventListener('pointerdown', start, { once: true });
        window.addEventListener('keydown', start, { once: true });
        return () => {
            window.removeEventListener('pointerdown', start);
            window.removeEventListener('keydown', start);
        };
    }, [hasStarted]);

    useEffect(() => {
        if (studyMode !== 'swipe') return;
        if (!loading && currentWord && currentWord.highlightedText && completionStage === 'learning' && hasStarted) {
            const isRecognition = !currentWord.cardType || currentWord.cardType === 0;
            const isProduction = currentWord.cardType === 1;

            if ((isRecognition && revealLevel === 0) || (isProduction && revealLevel === 1)) {
                const timer = setTimeout(() => {
                    const cleanWord = decodeHtmlEntities(currentWord.highlightedText || '');
                    playTTS(cleanWord, currentWord.id, learningLanguage || 'en');
                }, 300);
                return () => clearTimeout(timer);
            }
        }
    }, [studyMode, currentIndex, currentWord, loading, completionStage, revealLevel, learningLanguage, playTTS, hasStarted]);

    // 4. AI Story Generation State
    const [generatedText, setGeneratedText] = useState<string | null>(null);
    const [fluentStory, setFluentStory] = useState<string | null>(null);
    const [sessionQuestions, setSessionQuestions] = useState<string | null>(null);
    const [isGeneratingText, setIsGeneratingText] = useState(false);
    const [generationError, setGenerationError] = useState<string | null>(null);
    const [activeStoryTab, setActiveStoryTab] = useState<'original' | 'fluent' | 'questions'>('original');
    const hasTriggeredGeneration = useRef(false);

    const handleGenerateStory = useCallback(async () => {
        if (sessionWords.length === 0 || loading || isGeneratingText) return;

        hasTriggeredGeneration.current = true;
        setIsGeneratingText(true);
        setGenerationError(null);

        try {
            const apiWords = sessionWords.map(w => ({
                word: w.word,
                meaning: w.definition
                    ? (w.translation && w.translation !== w.definition
                        ? `${w.definition} (${w.translation})`
                        : w.definition)
                    : w.translation || '',
                context: w.context
            }));

            const summary = await DictionaryService.generateSessionSummary(
                apiWords,
                learningLanguage || 'en',
                nativeLanguage(fluentLanguage)
            );

            if (summary && summary.originalStory) {
                setGeneratedText(summary.originalStory);
                setFluentStory(summary.fluentStory || summary.originalStory);
                setSessionQuestions(Array.isArray(summary.questions) ? summary.questions.join('\n') : (summary.questions || ''));
                setGenerationError(null);
            } else {
                setGenerationError('empty_response');
            }
        } catch (error: unknown) {
            console.error('Failed to generate session content:', error);
            const message = error instanceof Error ? error.message : 'Failed to generate session content';
            setGenerationError(message);
        } finally {
            setIsGeneratingText(false);
        }
    }, [sessionWords, loading, isGeneratingText, learningLanguage, fluentLanguage]);

    const handleRetryGeneration = useCallback(() => {
        hasTriggeredGeneration.current = false;
        setGenerationError(null);
        setGeneratedText(null);
        setFluentStory(null);
        setSessionQuestions(null);
        handleGenerateStory();
    }, [handleGenerateStory]);

    useEffect(() => {
        if (
            completionStage === 'story' &&
            sessionWords.length > 0 &&
            !generatedText &&
            !isGeneratingText &&
            !loading &&
            !hasTriggeredGeneration.current &&
            !generationError
        ) {
            handleGenerateStory();
        }
    }, [completionStage, sessionWords.length, generatedText, isGeneratingText, loading, generationError, handleGenerateStory]);

    // 5. Interactive Tooltip Handling
    const [tooltipState, setTooltipState] = useState<{ text: string; x: number; y: number } | null>(null);

    const highlightText = useCallback((text: string | null) => {
        return highlightStoryText(text, sessionWords, styles.dictionaryWord);
    }, [sessionWords]);

    useEffect(() => {
        const handleShowTooltip = (e: MouseEvent | TouchEvent) => {
            const target = e.target as HTMLElement;
            if (target && target.classList && target.classList.contains(styles.dictionaryWord)) {
                const translationRaw = target.getAttribute('data-translation');
                const translation = translationRaw ? decodeHtmlEntities(translationRaw).trim() : '';

                if (translation) {
                    const rect = target.getBoundingClientRect();
                    const scrollTop = window.scrollY || document.documentElement.scrollTop;
                    const scrollLeft = window.scrollX || document.documentElement.scrollLeft;

                    let x = rect.left + scrollLeft + rect.width / 2;
                    let y = rect.top + scrollTop - 30;

                    if ('touches' in e && e.touches.length > 0) {
                        const touch = e.touches[0];
                        x = touch.pageX;
                        y = touch.pageY - 60;
                    }

                    setTooltipState({ text: translation, x, y });
                }
            } else if (e.type === 'touchstart' || e.type === 'mousedown') {
                setTooltipState(null);
            }
        };

        const handleHideTooltip = (e: MouseEvent) => {
            const target = e.target as HTMLElement;
            if (target && target.classList && target.classList.contains(styles.dictionaryWord)) {
                setTooltipState(null);
            }
        };

        document.addEventListener('mouseover', handleShowTooltip);
        document.addEventListener('mouseout', handleHideTooltip);
        document.addEventListener('touchstart', handleShowTooltip, { passive: true });

        return () => {
            document.removeEventListener('mouseover', handleShowTooltip);
            document.removeEventListener('mouseout', handleHideTooltip);
            document.removeEventListener('touchstart', handleShowTooltip);
        };
    }, []);

    const redirectToYouglish = (word: string) => {
        const youglishURL = `https://youglish.com/pronounce/${word}/english`;
        window.open(youglishURL, '_blank');
    };

    const isSyncingAnswer = sync.status === 'sending';
    const isBlockingSyncState = sync.status !== 'idle' && !isSyncingAnswer;

    if (loading || isBlockingSyncState) {
        const messages = {
            idle: 'Loading...',
            sending: 'Saving your answer…',
            offline: 'Offline. Your answer is saved on this device. We’ll retry when you reconnect.',
            error: 'Could not confirm your answer. Retry to continue.',
            storage: 'Cannot access saved answers. Keep this tab open, allow browser storage or free up space, then retry.',
            conflict: 'A card changed or was removed. The outdated answer was not applied.',
            reload: 'The account or card data changed. Reload to start a fresh session.',
        };
        const state = loading && sync.status === 'sending' ? 'idle' : sync.status;
        const action = state === 'conflict' ? 'Dismiss outdated answer and refresh' :
            state === 'reload' ? 'Reload' : 'Retry';
        return (
            <div className={styles.pageContainer}>
                <div className={styles.ambientGlow} />
                <div className={`${styles.ambientGlow} ${styles.ambientGlowSecond}`} />
                <div className={styles.content}>
                    <div className={styles.loadingContainer}>
                        <div role="status" className={styles.loadingText}>
                            {intl.formatMessage({ id: 'review.sync.' + state, defaultMessage: messages[state] })}
                        </div>
                        {state !== 'idle' && state !== 'sending' && (
                            <button type="button" className={styles.primaryButton} onClick={sync.resume}>
                                {intl.formatMessage({ id: 'review.sync.action.' + state, defaultMessage: action })}
                            </button>
                        )}
                    </div>
                </div>
            </div>
        );
    }

    if (loadFailed) {
        return <div role="alert">
            <p>{intl.formatMessage({ id: 'flashcards.loadFailed', defaultMessage: 'Could not load practice cards. Check your connection and retry.' })}</p>
            <button type="button" className={styles.primaryButton} onClick={() => applyFilters(filters)}>{intl.formatMessage({ id: 'common.retry', defaultMessage: 'Retry' })}</button>
        </div>;
    }

    const progressPercent = sessionTotal > 0 ? Math.min(100, (goodIds.size / sessionTotal) * 100) : 0;
    const upcomingCount = Math.min(2, Math.max(0, reviewWords.length - currentIndex - 1));
    const canSwipeCurrent = Boolean(currentWord && revealLevel >= 1 && !isSyncingAnswer);
    const currentPair = selectCardPair(reviewWords, currentIndex);

    const studyModeOptions: { value: StudyMode; label: string }[] = [
        {
            value: 'swipe',
            label: intl.formatMessage({ id: 'flashcards.mode.swipe', defaultMessage: 'Swipe cards' }),
        },
        {
            value: 'sentence_pair',
            label: intl.formatMessage({ id: 'flashcards.mode.sentencePair', defaultMessage: '2-Word Sentence' }),
        },
        ...(isVoiceRecallEnabled()
            ? [
                  {
                      value: 'voice_recall' as StudyMode,
                      label: intl.formatMessage({
                          id: 'flashcards.mode.voiceRecall',
                          defaultMessage: 'Voice Recall',
                      }),
                  },
              ]
            : []),
    ];

    return (
        <div className={styles.pageContainer}>
            <div className={styles.ambientGlow} />
            <div className={`${styles.ambientGlow} ${styles.ambientGlowSecond}`} />

            <div className={styles.content}>
                <div className="flex flex-col flex-1 items-center justify-start pt-8 sm:pt-[10vh] pb-8">
                    {!showCheckpoint && completionStage === 'learning' && (
                        <>
                            <div className="mb-3 px-6 flex justify-center">
                                <SegmentedControl
                                    options={studyModeOptions}
                                    value={studyMode}
                                    onChange={setStudyMode}
                                    ariaLabel={intl.formatMessage({ id: 'flashcards.mode.label', defaultMessage: 'Study mode' })}
                                    roleMode="group"
                                    variant="light"
                                    size="sm"
                                    disabled={loading || isSyncingAnswer}
                                />
                            </div>
                            <SessionFilterBar
                                filters={filters}
                                hasActiveFilters={hasActiveFilters}
                                disabled={loading || isSyncingAnswer}
                                onApplyFilters={applyFilters}
                                onResetFilters={resetFilters}
                            />
                        </>
                    )}
                    {showCheckpoint ? (
                        <div className={styles.completionContainer}>
                            <div className={styles.checkpointContent}>
                                <h2 className={styles.checkpointTitle}>
                                    {intl.formatMessage({ id: 'flashcards.checkpointTitle', defaultMessage: '{count} cards done' }, { count: ratingsCount })}
                                </h2>
                                <p className={styles.checkpointDescription}>
                                    {intl.formatMessage({ id: 'flashcards.checkpointDescription', defaultMessage: 'Nice work. You can stop here and the rest will wait for you, or keep going.' })}
                                </p>
                                <div className={styles.checkpointActions}>
                                    <button
                                        type="button"
                                        onClick={handleContinueCheckpoint}
                                        className={styles.activePracticeButton}
                                    >
                                        <span>{intl.formatMessage({ id: 'flashcards.checkpointContinue', defaultMessage: 'Keep going' })}</span>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={handleFinishEarly}
                                        className={styles.refreshButton}
                                    >
                                        <span>{intl.formatMessage({ id: 'flashcards.checkpointFinish', defaultMessage: 'Finish for today' })}</span>
                                    </button>
                                </div>
                            </div>
                        </div>
                    ) : currentWord ? (
                        <div className={`w-full ${studyMode === 'sentence_pair' || studyMode === 'voice_recall' ? 'max-w-3xl' : 'max-w-2xl'} mx-auto px-6 relative perspective-1000 z-0`}>
                            <div className={styles.progressWrap}>
                                <div
                                    className={styles.progressTrack}
                                    role="progressbar"
                                    aria-label={intl.formatMessage({ id: 'flashcards.progressLabel', defaultMessage: 'Session progress' })}
                                    aria-valuemin={0}
                                    aria-valuemax={sessionTotal}
                                    aria-valuenow={goodIds.size}
                                >
                                    <div className={styles.progressFill} style={{ width: `${progressPercent}%` }}>
                                        {goodIds.size > 0 && <span key={goodIds.size} className={styles.progressSpark} />}
                                    </div>
                                </div>
                                {progressPercent >= 50 && progressPercent < 100 && (
                                    <p className={styles.milestone}>
                                        {intl.formatMessage({ id: 'flashcards.halfway', defaultMessage: 'Halfway there. Keep it up!' })}
                                    </p>
                                )}
                            </div>

                            {studyMode === 'voice_recall' ? (
                                <VoiceRecallWorkspace
                                    cards={currentPair}
                                    learningLanguage={learningLanguage || 'en'}
                                    fluentLanguage={nativeLanguage(fluentLanguage)}
                                    playingItemId={playingItemId}
                                    onPlayPronunciation={(text, id) =>
                                        playTTS(text, id, learningLanguage || 'en')
                                    }
                                    onWordClick={redirectToYouglish}
                                    onCompletePair={(cardIds, rating, elapsedMs) =>
                                        handleBatchRating(cardIds, rating, elapsedMs)
                                    }
                                />
                            ) : studyMode === 'sentence_pair' ? (
                                <SentencePairWorkspace
                                    cards={currentPair}
                                    learningLanguage={learningLanguage || 'en'}
                                    fluentLanguage={nativeLanguage(fluentLanguage)}
                                    playingItemId={playingItemId}
                                    onPlayPronunciation={(text, id) =>
                                        playTTS(text, id, learningLanguage || 'en')
                                    }
                                    onWordClick={redirectToYouglish}
                                    onCompletePair={(cardIds, rating, elapsedMs) =>
                                        handleBatchRating(cardIds, rating, elapsedMs)
                                    }
                                />
                            ) : (
                                <>
                                    <div className="w-full">
                                        <SwipeDeck
                                            ref={swipeDeckRef}
                                            cardKey={currentWord.id}
                                            upcomingCount={upcomingCount}
                                            canSwipe={canSwipeCurrent}
                                            pending={isSyncingAnswer}
                                            rightLabel={intl.formatMessage({ id: 'flashcards.good', defaultMessage: 'Good' })}
                                            leftLabel={intl.formatMessage({ id: 'flashcards.again', defaultMessage: 'Again' })}
                                            onSwipeRight={() => handleRating('good')}
                                            onSwipeLeft={() => handleRating('again')}
                                        >
                                            <Flashcard
                                                word={currentWord.highlightedText || ''}
                                                transcription={currentWord.transcription || ''}
                                                definition={currentWord.definition || ''}
                                                translatedText={currentWord.translatedText || ''}
                                                context={currentWord.context || ''}
                                                note={currentWord.note || ''}
                                                imageUrl={currentWord.imageUrl || ''}
                                                revealLevel={revealLevel}
                                                cardType={currentWord.cardType}
                                                isPlaying={playingItemId === currentWord.id}
                                                onRevealNext={revealNext}
                                                onPlayPronunciation={() => currentWord.highlightedText && playTTS(decodeHtmlEntities(currentWord.highlightedText), currentWord.id, learningLanguage || 'en')}
                                                onWordClick={() => currentWord.highlightedText && redirectToYouglish(currentWord.highlightedText)}
                                            />
                                        </SwipeDeck>
                                        {revealLevel >= 1 && (
                                            <SceneReplay key={currentWord.id} context={currentWord.context}
                                                resourceName={currentWord.resourceName} sourceUrl={currentWord.sourceUrl}
                                                timestampSec={currentWord.timestampSec} />
                                        )}
                                    </div>

                                    <div className="mt-3 z-10">
                                        <p
                                            className={`${styles.swipeInstruction} ${canSwipeCurrent ? styles.swipeInstructionReady : ''}`}
                                            aria-live="polite"
                                        >
                                            <span className={styles.swipeInstructionDesktop}>
                                                {intl.formatMessage({
                                                    id: 'flashcards.dragInstruction',
                                                    defaultMessage: '← Grab & drag the card left if you forgot · right if you remember →',
                                                })}
                                            </span>
                                            <span className={styles.swipeInstructionMobile}>
                                                {intl.formatMessage({
                                                    id: 'flashcards.swipeInstruction',
                                                    defaultMessage: '← Swipe left if you forgot · Swipe right if you remember →',
                                                })}
                                            </span>
                                        </p>
                                    </div>
                                </>
                            )}
                        </div>
                    ) : reviewWords.length === 0 && answeredIds.size === 0 && hasActiveFilters ? (
                        <div className={styles.emptyContainer}>
                            <div className={styles.emptyContent}>
                                <div className={styles.emptyIconWrapper}>
                                    <BookOpen size={48} className={styles.emptyIcon} />
                                </div>
                                <h2 className={styles.emptyTitle}>
                                    {intl.formatMessage({ id: 'flashcards.filter.emptyTitle', defaultMessage: 'No cards match this filter' })}
                                </h2>
                                <p className={styles.emptyDescription}>
                                    {intl.formatMessage({ id: 'flashcards.filter.emptyDescription', defaultMessage: 'Try switching to another source, category, or reset filters to return to your daily queue.' })}
                                </p>
                                <div className={styles.emptyActions}>
                                    <button
                                        type="button"
                                        onClick={resetFilters}
                                        className={styles.primaryButton}
                                    >
                                        <RotateCcw size={18} />
                                        <span>{intl.formatMessage({ id: 'flashcards.filter.resetAction', defaultMessage: 'Reset filters' })}</span>
                                    </button>
                                </div>
                            </div>
                        </div>
                    ) : reviewWords.length === 0 && answeredIds.size === 0 && totalDictionarySize === 0 ? (
                        <div className={styles.emptyContainer}>
                            <div className={styles.emptyContent}>
                                <div className={styles.emptyIconWrapper}>
                                    <BookOpen size={48} className={styles.emptyIcon} />
                                </div>
                                <h2 className={styles.emptyTitle}>
                                    {intl.formatMessage({ id: 'flashcards.emptyDictionaryTitle' })}
                                </h2>
                                <p className={styles.emptyDescription}>
                                    {intl.formatMessage({ id: 'flashcards.emptyDictionaryDescription' })}
                                </p>
                                <div className={styles.emptyActions}>
                                    <button
                                        onClick={() => navigate('/')}
                                        className={styles.primaryButton}
                                    >
                                        <Layout size={20} />
                                        <span>{intl.formatMessage({ id: 'flashcards.backToDashboard' })}</span>
                                    </button>
                                </div>
                            </div>
                        </div>
                    ) : completionStage === 'story' ? (
                        <div className={styles.completionContainer}>
                            <div className={styles.storyContent}>
                                <div className={styles.storyBlock}>
                                    <div className={styles.storyHeaderWrapper}>
                                        <div className={styles.storyTabs} role="tablist">
                                            <button
                                                onClick={() => setActiveStoryTab('original')}
                                                className={`${styles.storyTab} ${activeStoryTab === 'original' ? styles.storyTabActive : ''}`}
                                                title={intl.formatMessage({ id: 'flashcards.originalStory' })}
                                                aria-label={intl.formatMessage({ id: 'flashcards.originalStory', defaultMessage: 'Native Integration' })}
                                                role="tab"
                                                aria-selected={activeStoryTab === 'original'}
                                            >
                                                <Languages size={18} />
                                            </button>
                                            <button
                                                onClick={() => setActiveStoryTab('fluent')}
                                                className={`${styles.storyTab} ${activeStoryTab === 'fluent' ? styles.storyTabActive : ''}`}
                                                title={intl.formatMessage({ id: 'flashcards.fluentStory' })}
                                                aria-label={intl.formatMessage({ id: 'flashcards.fluentStory', defaultMessage: 'Dual-Language Mastery' })}
                                                role="tab"
                                                aria-selected={activeStoryTab === 'fluent'}
                                            >
                                                <Lightbulb size={18} />
                                            </button>
                                            <button
                                                onClick={() => setActiveStoryTab('questions')}
                                                className={`${styles.storyTab} ${activeStoryTab === 'questions' ? styles.storyTabActive : ''}`}
                                                title={intl.formatMessage({ id: 'flashcards.sessionQuestions' })}
                                                aria-label={intl.formatMessage({ id: 'flashcards.sessionQuestions', defaultMessage: 'Speaking Practice' })}
                                                role="tab"
                                                aria-selected={activeStoryTab === 'questions'}
                                            >
                                                <MessageSquare size={18} />
                                            </button>
                                        </div>
                                        {generatedText && !isGeneratingText && (
                                            <button
                                                onClick={handleRetryGeneration}
                                                className={styles.storyActionBtn}
                                                title={intl.formatMessage({ id: 'flashcards.regenerate', defaultMessage: 'Regenerate' })}
                                                aria-label={intl.formatMessage({ id: 'flashcards.regenerateStory', defaultMessage: 'Regenerate story' })}
                                            >
                                                <RotateCcw size={16} />
                                            </button>
                                        )}
                                    </div>

                                    {isGeneratingText ? (
                                        <div className={styles.storyLoadingContainer}>
                                            <div className={styles.storyLoadingHeader}>
                                                <Lightbulb size={18} className={styles.spinningIcon} />
                                                <span>
                                                    {intl.formatMessage({ id: 'flashcards.generatingStory', defaultMessage: "Generating story..." })}
                                                </span>
                                            </div>
                                            <div className={styles.pulseContainer}>
                                                <div className={styles.pulseLine} style={{ width: '100%' }}></div>
                                                <div className={styles.pulseLine} style={{ width: '88%' }}></div>
                                                <div className={styles.pulseLine} style={{ width: '92%' }}></div>
                                                <div className={styles.pulseLine} style={{ width: '65%' }}></div>
                                            </div>
                                        </div>
                                    ) : generationError && !generatedText ? (
                                        <div className={styles.storyErrorContainer}>
                                            <div className={styles.storyErrorIconWrapper}>
                                                <AlertCircle size={24} className={styles.storyErrorIcon} />
                                            </div>
                                            <h3 className={styles.storyErrorTitle}>
                                                {intl.formatMessage({ id: 'flashcards.generationErrorTitle', defaultMessage: 'Story generation unavailable' })}
                                            </h3>
                                            <p className={styles.storyErrorText}>
                                                {intl.formatMessage({ id: 'flashcards.generationError', defaultMessage: 'Could not generate story with current AI providers. You can try again or proceed.' })}
                                            </p>
                                            <div style={{ display: 'flex', gap: '10px', marginTop: '12px', justifyContent: 'center' }}>
                                                <button
                                                    onClick={handleRetryGeneration}
                                                    className={styles.storyRetryButton}
                                                >
                                                    <RotateCcw size={16} />
                                                    <span>{intl.formatMessage({ id: 'flashcards.retry', defaultMessage: 'Try again' })}</span>
                                                </button>
                                                <button
                                                    onClick={() => setCompletionStage('finished')}
                                                    className={styles.storyRetryButton}
                                                    style={{ background: 'rgba(255, 255, 255, 0.08)', borderColor: 'rgba(255, 255, 255, 0.15)' }}
                                                >
                                                    <span>{intl.formatMessage({ id: 'flashcards.continue', defaultMessage: 'Continue' })}</span>
                                                </button>
                                            </div>
                                        </div>
                                    ) : (
                                        <div className={styles.storyText}>
                                            {activeStoryTab === 'original' && (
                                                <div dangerouslySetInnerHTML={{
                                                    __html: highlightText(generatedText) || ''
                                                }} />
                                            )}
                                            {activeStoryTab === 'fluent' && (
                                                <div dangerouslySetInnerHTML={{
                                                    __html: highlightText(fluentStory || generatedText) || ''
                                                }} />
                                            )}
                                            {activeStoryTab === 'questions' && (
                                                <div className={styles.questionsList}>
                                                    {sessionQuestions ? sessionQuestions.split('\n').filter(q => q.trim()).map((q, i) => (
                                                        <div
                                                            key={i}
                                                            className={styles.questionItem}
                                                            dangerouslySetInnerHTML={{ __html: highlightText(q.trim()) }}
                                                        />
                                                    )) : (
                                                        <div className={styles.emptyQuestionsHint}>
                                                            {intl.formatMessage({ id: 'flashcards.noQuestions', defaultMessage: 'No practice questions available for this session.' })}
                                                        </div>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </div>

                                <button
                                    onClick={() => setCompletionStage('finished')}
                                    className={styles.primaryButton}
                                    style={{ marginTop: '1rem' }}
                                >
                                    <span>{generatedText ? intl.formatMessage({ id: 'flashcards.iNotedIt' }) : intl.formatMessage({ id: 'flashcards.skip', defaultMessage: 'Skip' })}</span>
                                </button>
                            </div>
                        </div>
                    ) : inDialogue && sessionWords.length > 0 ? (
                        <SessionDialogue words={sessionWords} language={learningLanguage || 'en'} onExit={() => setInDialogue(false)} />
                    ) : (
                        <div className={styles.completionContainer}>
                            <div className={styles.completionContent}>
                                <div className={styles.completionIcon}>
                                    <svg className={styles.checkIcon} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                                    </svg>
                                </div>
                                <h2 className={styles.completionTitle}>
                                    {intl.formatMessage({ id: 'flashcards.allCardsReviewed' })}
                                </h2>
                                <p className={styles.completionDescription}>
                                    {Math.max(initialCardsCount, answeredIds.size) > 0 && sessionWords.length > 0
                                        ? intl.formatMessage({ id: 'flashcards.sessionSummary', defaultMessage: "Great job today! You've reviewed {cards} cards across {words} unique words." }, { cards: Math.max(initialCardsCount, answeredIds.size), words: sessionWords.length })
                                        : intl.formatMessage({ id: 'flashcards.greatJob' })}
                                </p>

                                <div className={styles.completionActions}>
                                    {sessionWords.length > 0 && (
                                        <button type="button" className={styles.activePracticeButton} onClick={() => setInDialogue(true)}>
                                            <MessageSquare size={16} aria-hidden="true" />
                                            {intl.formatMessage({ id: 'dialogue.title', defaultMessage: 'Short dialogue' })}
                                        </button>
                                    )}
                                    {onStartActivePractice && sessionWords.length > 0 && (
                                        <button
                                            onClick={() => onStartActivePractice(sessionWords)}
                                            className={styles.refreshButton}
                                        >
                                            <Lightbulb size={16} />
                                            <span>{intl.formatMessage({ id: 'flashcards.practiceActively', defaultMessage: 'Practice these {count} words actively' }, { count: sessionWords.length })}</span>
                                        </button>
                                    )}

                                    <button
                                        onClick={() => navigate('/')}
                                        className={onStartActivePractice && sessionWords.length > 0 ? styles.refreshButton : styles.activePracticeButton}
                                    >
                                        <Layout size={16} />
                                        <span>{intl.formatMessage({ id: 'flashcards.backToDashboard', defaultMessage: 'Back to Dashboard' })}</span>
                                    </button>

                                    <button
                                        onClick={handleRefresh}
                                        disabled={loading}
                                        className={styles.refreshButton}
                                    >
                                        <RefreshCw className={`${styles.refreshIcon} ${loading ? styles.spinning : ''}`} />
                                        <span>{loading ? intl.formatMessage({ id: 'flashcards.studyingMore' }) : intl.formatMessage({ id: 'flashcards.studyMore' })}</span>
                                    </button>
                                </div>
                            </div>
                        </div>
                    )}
                    {tooltipState && createPortal(
                        <div
                            className={styles.wordTooltip}
                            style={{
                                left: tooltipState.x,
                                top: tooltipState.y
                            }}
                        >
                            {tooltipState.text}
                        </div>,
                        document.body
                    )}
                </div>
            </div>
        </div>
    );
};

export default FlashcardsGame;
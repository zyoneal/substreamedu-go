import React, { useState, useEffect, useRef, useCallback, useContext, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { useIntl } from 'react-intl';
import { useNavigate } from 'react-router-dom';

import RefreshCw from 'lucide-react/dist/esm/icons/refresh-cw';
import Layout from 'lucide-react/dist/esm/icons/layout';
import Lightbulb from 'lucide-react/dist/esm/icons/sparkles';
import MessageSquare from 'lucide-react/dist/esm/icons/message-square';
import RotateCcw from 'lucide-react/dist/esm/icons/rotate-ccw';

import { DictionaryService } from '../../services/DictionaryService';
import { LanguageContext } from '../LanguageContext';
import { useTTS } from '../../hooks/useTTS';
import { SessionDialogue } from './components/SessionDialogue';
import { SceneReplay } from './components/SceneReplay';
import Flashcard from './Flashcard';
import { SegmentedControl } from '../ui/SegmentedControl';
import { SessionFilterBar } from './components/SessionFilterBar';
import { SentencePairWorkspace } from './components/SentencePairWorkspace';
import { VoiceRecallWorkspace } from './components/VoiceRecallWorkspace';
import { isVoiceRecallEnabled } from '../../constants/featureFlags';
import { useFlashcardsSession, DictionaryItem, Rating } from './hooks/useFlashcardsSession';
import { useFlashcardsKeyboard } from './hooks/useFlashcardsKeyboard';
import { highlightStoryText, decodeHtmlEntities } from './utils/storyHighlightUtils';
import { selectCardPair } from './utils/pairSessionUtils';
import type { Exit } from '../PhraseStage/journey';
import { AnswerBar } from './room/AnswerBar';
import { PhraseRoom } from './room/PhraseRoom';
import { PlainRoom } from './room/PlainRoom';
import { SayingRoom } from './room/SayingRoom';
import { createRoomPlan, FIRST_ROOM, RoomColor, RoomPhrase, roomPhrase, sayingPhrase } from './room/room.logic';
import room from './room/Room.module.css';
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
    const [roomOf] = useState(createRoomPlan);
    /** The rated phrase and the way out of its room, until the next one arrives. */
    const [exit, setExit] = useState<{ key: string; way: Exit } | null>(null);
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
    } = useFlashcardsSession();

    const nativeCode = nativeLanguage(fluentLanguage);
    const toPhrase = useCallback((card: DictionaryItem): RoomPhrase => roomPhrase({
        key: `${card.id}:${card.totalReviews ?? 0}`,
        room: roomOf(card.id),
        word: decodeHtmlEntities(card.highlightedText || ''),
        translation: decodeHtmlEntities(card.translatedText || ''),
        definition: decodeHtmlEntities(card.definition || ''),
        production: card.cardType === 1,
    }, nativeCode), [roomOf, nativeCode]);
    const phrase = useMemo(() => currentWord && toPhrase(currentWord), [currentWord, toPhrase]);
    /** Loading waits in the room of the first or the last phrase instead of flashing another colour. */
    const lastRoom = useRef<RoomColor>(FIRST_ROOM);
    useEffect(() => { if (phrase) lastRoom.current = phrase.room; }, [phrase]);
    const upcoming = reviewWords[currentIndex + 1];
    const nextPhrase = useMemo(() => (upcoming ? toPhrase(upcoming) : sayingPhrase('finish', 'open', 'film', intl.locale)), [upcoming, toPhrase, intl.locale]);
    const rate = (rating: Rating) => {
        if (phrase) setExit({ key: phrase.key, way: rating === 'good' ? 'door' : 'dust' });
        handleRating(rating);
    };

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
        onRateAgain: () => rate('again'),
        onRateGood: () => rate('good'),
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
                nativeCode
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
    }, [sessionWords, loading, isGeneratingText, learningLanguage, nativeCode]);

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
            <PlainRoom room={lastRoom.current} center>
                <p role="status" className={room.lead}>
                    {intl.formatMessage({ id: 'review.sync.' + state, defaultMessage: messages[state] })}
                </p>
                {state !== 'idle' && state !== 'sending' && (
                    <div className={room.actions}>
                        <button type="button" className={room.boxButton} onClick={sync.resume}>
                            {intl.formatMessage({ id: 'review.sync.action.' + state, defaultMessage: action })}
                        </button>
                    </div>
                )}
            </PlainRoom>
        );
    }

    if (loadFailed) {
        return (
            <PlainRoom room={lastRoom.current} center>
                <div role="alert">
                    <p className={room.lead}>{intl.formatMessage({ id: 'flashcards.loadFailed', defaultMessage: 'Could not load practice cards. Check your connection and retry.' })}</p>
                    <div className={room.actions}>
                        <button type="button" className={room.boxButton} onClick={() => applyFilters(filters)}>{intl.formatMessage({ id: 'common.retry', defaultMessage: 'Retry' })}</button>
                    </div>
                </div>
            </PlainRoom>
        );
    }

    const progressPercent = sessionTotal > 0 ? Math.min(100, (goodIds.size / sessionTotal) * 100) : 0;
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

    const sceneLabel = intl.formatMessage({ id: 'flashcards.room', defaultMessage: 'Practice' });
    const toolbar = (
        <>
            <div className={room.toolbar}>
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
                <SessionFilterBar
                    filters={filters}
                    hasActiveFilters={hasActiveFilters}
                    disabled={loading || isSyncingAnswer}
                    onApplyFilters={applyFilters}
                    onResetFilters={resetFilters}
                />
            </div>
            {currentWord && (
                <div className={styles.progress}>
                    <div
                        className={styles.progressTrack}
                        role="progressbar"
                        aria-label={intl.formatMessage({ id: 'flashcards.progressLabel', defaultMessage: 'Session progress' })}
                        aria-valuemin={0}
                        aria-valuemax={sessionTotal}
                        aria-valuenow={goodIds.size}
                    >
                        <div className={styles.progressFill} style={{ width: `${progressPercent}%` }} />
                    </div>
                    <span className={room.count} aria-hidden="true">{goodIds.size} / {sessionTotal}</span>
                </div>
            )}
        </>
    );

    if (showCheckpoint) {
        return (
            <PhraseRoom key="scene" phrase={sayingPhrase('checkpoint', 'open', 'film', intl.locale)} next={phrase} answered={false} label={sceneLabel}>
                <h2 className={room.title}>
                    {intl.formatMessage({ id: 'flashcards.checkpointTitle', defaultMessage: '{count} cards done' }, { count: ratingsCount })}
                </h2>
                <p className={room.lead}>
                    {intl.formatMessage({ id: 'flashcards.checkpointDescription', defaultMessage: 'Nice work. You can stop here and the rest will wait for you, or keep going.' })}
                </p>
                <div className={room.actions}>
                    <button type="button" onClick={handleContinueCheckpoint} className={room.boxButton}>
                        {intl.formatMessage({ id: 'flashcards.checkpointContinue', defaultMessage: 'Keep going' })}
                    </button>
                    <button type="button" onClick={handleFinishEarly} className={room.lineButton}>
                        {intl.formatMessage({ id: 'flashcards.checkpointFinish', defaultMessage: 'Finish for today' })}
                    </button>
                </div>
            </PhraseRoom>
        );
    }

    if (currentWord && phrase && studyMode === 'swipe') {
        const answered = revealLevel >= 1;
        const pullRate = (direction: -1 | 1) => rate(direction === 1 ? 'good' : 'again');
        return (
            <PhraseRoom
                key="scene"
                phrase={phrase}
                from={lastRoom.current}
                next={nextPhrase}
                answered={answered}
                leaving={isSyncingAnswer && exit?.key === phrase.key ? exit.way : null}
                toolbar={toolbar}
                onReveal={revealNext}
                onRate={pullRate}
                label={sceneLabel}
                bar={(
                    <AnswerBar
                        answered={answered}
                        pending={isSyncingAnswer}
                        onReveal={revealNext}
                        onRate={pullRate}
                        reveal={intl.formatMessage({ id: 'flashcards.tapToReveal', defaultMessage: 'Tap to reveal' })}
                        forgot={intl.formatMessage({ id: 'flashcards.again', defaultMessage: 'Again' })}
                        remember={intl.formatMessage({ id: 'flashcards.good', defaultMessage: 'Good' })}
                    />
                )}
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
                    onPlayPronunciation={() => currentWord.highlightedText && playTTS(decodeHtmlEntities(currentWord.highlightedText), currentWord.id, learningLanguage || 'en')}
                    onWordClick={() => currentWord.highlightedText && redirectToYouglish(currentWord.highlightedText)}
                />
                {answered && (
                    <SceneReplay key={currentWord.id} context={currentWord.context}
                        resourceName={currentWord.resourceName} sourceUrl={currentWord.sourceUrl}
                        timestampSec={currentWord.timestampSec} />
                )}
                <p className={room.hint} aria-live="polite">
                    {answered && (
                        <>
                            <span className={styles.swipeInstructionDesktop}>
                                {intl.formatMessage({
                                    id: 'flashcards.dragInstruction',
                                    defaultMessage: 'Drag the phrase left if you forgot it, right if you remember. Keys: 1 and 2',
                                })}
                            </span>
                            <span className={styles.swipeInstructionMobile}>
                                {intl.formatMessage({
                                    id: 'flashcards.swipeInstruction',
                                    defaultMessage: 'Swipe left if you forgot, right if you remember',
                                })}
                            </span>
                        </>
                    )}
                </p>
            </PhraseRoom>
        );
    }

    if (currentWord) {
        const Workspace = studyMode === 'voice_recall' ? VoiceRecallWorkspace : SentencePairWorkspace;
        return (
            <PlainRoom>
                <div className="w-full">{toolbar}</div>
                <div className={styles.workspace}>
                    <Workspace
                        cards={currentPair}
                        learningLanguage={learningLanguage || 'en'}
                        fluentLanguage={nativeCode}
                        playingItemId={playingItemId}
                        onPlayPronunciation={(text, id) => playTTS(text, id, learningLanguage || 'en')}
                        onWordClick={redirectToYouglish}
                        onCompletePair={handleBatchRating}
                    />
                </div>
            </PlainRoom>
        );
    }

    if (reviewWords.length === 0 && answeredIds.size === 0 && hasActiveFilters) {
        return (
            <PlainRoom center>
                <h2 className={room.title}>
                    {intl.formatMessage({ id: 'flashcards.filter.emptyTitle', defaultMessage: 'No cards match this filter' })}
                </h2>
                <p className={room.lead}>
                    {intl.formatMessage({ id: 'flashcards.filter.emptyDescription', defaultMessage: 'Try switching to another source, category, or reset filters to return to your daily queue.' })}
                </p>
                <div className={room.actions}>
                    <button type="button" onClick={resetFilters} className={room.boxButton}>
                        <RotateCcw size={18} aria-hidden="true" />
                        {intl.formatMessage({ id: 'flashcards.filter.resetAction', defaultMessage: 'Reset filters' })}
                    </button>
                </div>
            </PlainRoom>
        );
    }

    if (reviewWords.length === 0 && answeredIds.size === 0 && totalDictionarySize === 0) {
        return (
            <SayingRoom key="scene" from={lastRoom.current} phrase={sayingPhrase('start', 'video', 'video', intl.locale)} label={sceneLabel}>
                <h2 className={room.title}>
                    {intl.formatMessage({ id: 'flashcards.emptyDictionaryTitle', defaultMessage: 'Your learning journey starts here' })}
                </h2>
                <p className={room.lead}>
                    {intl.formatMessage({ id: 'flashcards.emptyDictionaryDescription', defaultMessage: 'Your dictionary is currently empty. Add some words from movies, songs, or texts to start practicing with flashcards.' })}
                </p>
                <div className={room.actions}>
                    <button type="button" onClick={() => navigate('/')} className={room.boxButton}>
                        {intl.formatMessage({ id: 'flashcards.backToDashboard', defaultMessage: 'Back to Dashboard' })}
                    </button>
                </div>
            </SayingRoom>
        );
    }

    if (completionStage === 'story') {
        const storyTabs = [
            { id: 'original' as const, label: intl.formatMessage({ id: 'flashcards.originalStory', defaultMessage: 'Native Integration' }) },
            { id: 'fluent' as const, label: intl.formatMessage({ id: 'flashcards.fluentStory', defaultMessage: 'Dual-Language Mastery' }) },
            { id: 'questions' as const, label: intl.formatMessage({ id: 'flashcards.sessionQuestions', defaultMessage: 'Speaking Practice' }) },
        ];
        const questions = (sessionQuestions || '').split('\n').filter(q => q.trim());
        return (
            <PlainRoom room="open">
                <div className={styles.story}>
                    <div className={styles.storyHeader}>
                        <div className={styles.storyTabs} role="tablist">
                            {storyTabs.map(({ id, label }) => (
                                <button key={id} type="button" role="tab" className={styles.storyTab}
                                    aria-selected={activeStoryTab === id} onClick={() => setActiveStoryTab(id)}>
                                    {label}
                                </button>
                            ))}
                        </div>
                        {generatedText && !isGeneratingText && (
                            <button
                                type="button"
                                onClick={handleRetryGeneration}
                                className={styles.storyAgain}
                                data-tip={intl.formatMessage({ id: 'flashcards.regenerate', defaultMessage: 'Regenerate' })}
                                aria-label={intl.formatMessage({ id: 'flashcards.regenerateStory', defaultMessage: 'Regenerate story' })}
                            >
                                <RotateCcw size={20} aria-hidden="true" />
                            </button>
                        )}
                    </div>

                    {isGeneratingText ? (
                        <p className={styles.storyNote} role="status">
                            {intl.formatMessage({ id: 'flashcards.generatingStory', defaultMessage: 'Generating story...' })}
                        </p>
                    ) : generationError && !generatedText ? (
                        <div role="alert">
                            <h2 className={styles.storyNote}>
                                {intl.formatMessage({ id: 'flashcards.generationErrorTitle', defaultMessage: 'Story generation unavailable' })}
                            </h2>
                            <p className={room.lead}>
                                {intl.formatMessage({ id: 'flashcards.generationError', defaultMessage: 'Could not generate story with current AI providers. You can try again or proceed.' })}
                            </p>
                        </div>
                    ) : activeStoryTab === 'questions' ? (
                        questions.length > 0 ? (
                            <ul className={styles.questions}>
                                {questions.map((q, i) => <li key={i} dangerouslySetInnerHTML={{ __html: highlightText(q.trim()) }} />)}
                            </ul>
                        ) : (
                            <p className={room.lead}>
                                {intl.formatMessage({ id: 'flashcards.noQuestions', defaultMessage: 'No practice questions available for this session.' })}
                            </p>
                        )
                    ) : (
                        <div className={styles.storyText} dangerouslySetInnerHTML={{
                            __html: highlightText(activeStoryTab === 'fluent' ? fluentStory || generatedText : generatedText) || ''
                        }} />
                    )}

                    <div className={styles.storyActions}>
                        {generationError && !generatedText && !isGeneratingText && (
                            <button type="button" onClick={handleRetryGeneration} className={room.lineButton}>
                                <RotateCcw size={18} aria-hidden="true" />
                                {intl.formatMessage({ id: 'flashcards.retry', defaultMessage: 'Try again' })}
                            </button>
                        )}
                        <button type="button" onClick={() => setCompletionStage('finished')} className={room.boxButton}>
                            {generatedText ? intl.formatMessage({ id: 'flashcards.iNotedIt' }) : intl.formatMessage({ id: 'flashcards.skip', defaultMessage: 'Skip' })}
                        </button>
                    </div>
                </div>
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
            </PlainRoom>
        );
    }

    if (inDialogue && sessionWords.length > 0) {
        return (
            <PlainRoom>
                <SessionDialogue words={sessionWords} language={learningLanguage || 'en'} onExit={() => setInDialogue(false)} />
            </PlainRoom>
        );
    }

    const canPractice = Boolean(onStartActivePractice && sessionWords.length > 0);
    return (
        <SayingRoom key="scene" from={lastRoom.current} phrase={sayingPhrase('finish', 'open', 'film', intl.locale)} label={sceneLabel}>
            <h2 className={room.title}>
                {intl.formatMessage({ id: 'flashcards.allCardsReviewed' })}
            </h2>
            <p className={room.lead}>
                {Math.max(initialCardsCount, answeredIds.size) > 0 && sessionWords.length > 0
                    ? intl.formatMessage({ id: 'flashcards.sessionSummary', defaultMessage: "Great job today! You've reviewed {cards} cards across {words} unique words." }, { cards: Math.max(initialCardsCount, answeredIds.size), words: sessionWords.length })
                    : intl.formatMessage({ id: 'flashcards.greatJob' })}
            </p>
            <div className={room.actions}>
                {sessionWords.length > 0 && (
                    <button type="button" className={room.boxButton} onClick={() => setInDialogue(true)}>
                        <MessageSquare size={18} aria-hidden="true" />
                        {intl.formatMessage({ id: 'dialogue.title', defaultMessage: 'Short dialogue' })}
                    </button>
                )}
                {canPractice && (
                    <button type="button" onClick={() => onStartActivePractice?.(sessionWords)} className={room.lineButton}>
                        <Lightbulb size={18} aria-hidden="true" />
                        {intl.formatMessage({ id: 'flashcards.practiceActively', defaultMessage: 'Practice these {count} words actively' }, { count: sessionWords.length })}
                    </button>
                )}
                <button type="button" onClick={() => navigate('/')} className={canPractice ? room.lineButton : room.boxButton}>
                    <Layout size={18} aria-hidden="true" />
                    {intl.formatMessage({ id: 'flashcards.backToDashboard', defaultMessage: 'Back to Dashboard' })}
                </button>
                <button type="button" onClick={handleRefresh} className={room.lineButton}>
                    <RefreshCw size={18} aria-hidden="true" />
                    {intl.formatMessage({ id: 'flashcards.studyMore' })}
                </button>
            </div>
        </SayingRoom>
    );
};

export default FlashcardsGame;

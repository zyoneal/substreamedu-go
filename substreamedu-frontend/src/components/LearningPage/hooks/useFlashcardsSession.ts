import { useState, useEffect, useRef, useCallback } from 'react';
import { DictionaryService, SRSSessionFilters, SRSItemKind } from '../../../services/DictionaryService';
import { SessionWord } from '../utils/storyHighlightUtils';

export interface DictionaryItem {
    id: number;
    resourceName: string;
    highlightedText: string | null;
    translatedText: string | null;
    context: string | null;
    note: string | null;
    definition: string | null;
    imageUrl: string | null;
    transcription: string | null;
    repetitionLevel: number;
    interval: number;
    easeFactor: number;
    nextRepetitionDate: string;
    isLeech?: boolean;
    cardType?: number;
}

export type Rating = 'again' | 'good';

export const SESSION_STORAGE_KEY = 'srs_session_state';
export const SESSION_CHECKPOINT = 20;
export const READING_BASELINE_CHARS = 60;
export const READING_ALLOWANCE_MS_PER_CHAR = 25;
export const MAX_READING_ALLOWANCE_MS = 3000;
export const MIN_NORMALIZED_RECALL_MS = 500;

export const normalizeRecallLatencyMs = (
    rawElapsedMs: number,
    card: Pick<DictionaryItem, 'cardType' | 'highlightedText' | 'context' | 'definition' | 'translatedText'>
): number => {
    const safeRaw = Math.max(0, rawElapsedMs);
    const isProduction = card.cardType === 1;
    const frontText = isProduction
        ? `${card.definition || ''}${card.translatedText || ''}`
        : `${card.highlightedText || ''}${card.context || ''}`;
    const extraChars = Math.max(0, frontText.trim().length - READING_BASELINE_CHARS);
    if (extraChars === 0) {
        return safeRaw;
    }
    const readingAllowanceMs = Math.min(
        MAX_READING_ALLOWANCE_MS,
        extraChars * READING_ALLOWANCE_MS_PER_CHAR
    );
    return Math.max(
        Math.min(safeRaw, MIN_NORMALIZED_RECALL_MS),
        safeRaw - readingAllowanceMs
    );
};

export const DEFAULT_SRS_FILTERS: SRSSessionFilters = {
    resource: '',
    category: '',
    kind: 'all',
};

export const hasActiveSrsFilters = (filters: SRSSessionFilters): boolean =>
    Boolean(
        (filters.resource && filters.resource.trim()) ||
        (filters.category && filters.category.trim()) ||
        (filters.kind && filters.kind !== 'all')
    );

export const getFilterKey = (filters: SRSSessionFilters): string =>
    JSON.stringify({
        resource: (filters.resource || '').trim(),
        category: (filters.category || '').trim(),
        kind: filters.kind || 'all',
    });

const readInitialFiltersFromUrl = (): SRSSessionFilters => {
    if (typeof window === 'undefined') return DEFAULT_SRS_FILTERS;
    const params = new URLSearchParams(window.location.search);
    const rawKind = params.get('kind');
    const kind: SRSItemKind = rawKind === 'words' || rawKind === 'phrases' ? rawKind : 'all';
    return {
        resource: params.get('resource') || '',
        category: params.get('category') || '',
        kind,
    };
};

interface StoredSessionState {
    sessionId: string;
    filterKey?: string;
    wordIds: number[];
    words?: DictionaryItem[];
    currentIndex: number;
    answeredIds: number[];
    goodIds?: number[];
    startTime: number;
}

export interface UseFlashcardsSessionReturn {
    reviewWords: DictionaryItem[];
    currentWord?: DictionaryItem;
    currentIndex: number;
    revealLevel: 0 | 1 | 2 | 3;
    loading: boolean;
    totalDictionarySize: number | null;
    initialCardsCount: number;
    goodIds: Set<number>;
    sessionTotal: number;
    ratingsCount: number;
    showCheckpoint: boolean;
    direction: number;
    answeredIds: Set<number>;
    sessionWords: SessionWord[];
    completionStage: 'learning' | 'story' | 'finished';
    filters: SRSSessionFilters;
    hasActiveFilters: boolean;
    isCardInFlight: (id: number) => boolean;
    handleRating: (rating: Rating) => void;
    handleBatchRating: (cardIds: number[], rating: Rating, responseTimeMs?: number) => void;
    revealNext: () => void;
    changeCard: (index: number) => void;
    nextCard: () => void;
    prevCard: () => void;
    handleRefresh: () => void;
    handleFinishEarly: () => void;
    handleContinueCheckpoint: () => void;
    applyFilters: (nextFilters: SRSSessionFilters) => void;
    resetFilters: () => void;
    setCompletionStage: React.Dispatch<React.SetStateAction<'learning' | 'story' | 'finished'>>;
    setRevealLevel: React.Dispatch<React.SetStateAction<0 | 1 | 2 | 3>>;
    setSessionWords: React.Dispatch<React.SetStateAction<SessionWord[]>>;
}

export const useFlashcardsSession = (): UseFlashcardsSessionReturn => {
    const [filters, setFilters] = useState<SRSSessionFilters>(readInitialFiltersFromUrl);
    const filtersRef = useRef<SRSSessionFilters>(filters);
    filtersRef.current = filters;

    const [reviewWords, setReviewWords] = useState<DictionaryItem[]>([]);
    const [currentIndex, setCurrentIndex] = useState(0);
    const [revealLevel, setRevealLevel] = useState<0 | 1 | 2 | 3>(0);
    const [loading, setLoading] = useState(true);
    const [totalDictionarySize, setTotalDictionarySize] = useState<number | null>(null);
    const initialCardsCount = useRef<number>(0);
    const [goodIds, setGoodIds] = useState<Set<number>>(new Set());
    const [sessionTotal, setSessionTotal] = useState(0);
    const [ratingsCount, setRatingsCount] = useState(0);
    const [showCheckpoint, setShowCheckpoint] = useState(false);
    const checkpointShown = useRef(false);
    const [direction, setDirection] = useState(0);
    const [sessionId] = useState(() => Date.now().toString());
    const [answeredIds, setAnsweredIds] = useState<Set<number>>(new Set());
    const [cardStartTime, setCardStartTime] = useState<number>(Date.now());
    const [answerShownTime, setAnswerShownTime] = useState<number | null>(null);

    const [sessionWords, setSessionWords] = useState<SessionWord[]>([]);
    const inFlightCardIds = useRef<Set<number>>(new Set());
    const [completionStage, setCompletionStage] = useState<'learning' | 'story' | 'finished'>('learning');

    const saveSessionState = useCallback((
        words: DictionaryItem[],
        index: number,
        answered: Set<number>,
        good: Set<number>
    ) => {
        const state: StoredSessionState = {
            sessionId,
            filterKey: getFilterKey(filtersRef.current),
            wordIds: words.map(w => w.id),
            words,
            currentIndex: index,
            answeredIds: Array.from(answered),
            goodIds: Array.from(good),
            startTime: cardStartTime
        };
        localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(state));
    }, [sessionId, cardStartTime]);

    const fetchReviewWords = useCallback(async (forceRefresh = false, activeFilters: SRSSessionFilters = filtersRef.current) => {
        setLoading(true);
        try {
            if (forceRefresh) {
                await DictionaryService.refreshSRSSession();
            }
            const data = hasActiveSrsFilters(activeFilters)
                ? await DictionaryService.fetchSRSToday(activeFilters)
                : await DictionaryService.fetchSRSToday();
            const cards = data.cards || [];
            setReviewWords(cards);
            initialCardsCount.current = cards.length;
            setGoodIds(new Set());
            setSessionTotal(cards.length);
            setRatingsCount(0);
            setShowCheckpoint(false);
            checkpointShown.current = false;
            setTotalDictionarySize(data.totalDictionarySize);
            setAnsweredIds(new Set());
            setCurrentIndex(0);
            setRevealLevel(0);
            setAnswerShownTime(null);
            setCardStartTime(Date.now());

            localStorage.removeItem(SESSION_STORAGE_KEY);
            setSessionWords([]);
            setCompletionStage('learning');
        } catch (error) {
            console.error('Failed to fetch review words:', error);
        } finally {
            setLoading(false);
        }
    }, []);

    const restoreOrFetchSession = useCallback(async () => {
        setLoading(true);
        const activeFilters = filtersRef.current;
        const currentFilterKey = getFilterKey(activeFilters);
        try {
            const savedState = localStorage.getItem(SESSION_STORAGE_KEY);
            if (savedState) {
                const state: StoredSessionState = JSON.parse(savedState);
                const nowMs = Date.now();
                const sessionAge = nowMs - state.startTime;
                const isSameDay = new Date(state.startTime).toDateString() === new Date(nowMs).toDateString();
                const isSameFilter = (state.filterKey || getFilterKey(DEFAULT_SRS_FILTERS)) === currentFilterKey;
                if (isSameDay && isSameFilter && sessionAge < 24 * 60 * 60 * 1000) {
                    const sessionData = hasActiveSrsFilters(activeFilters)
                        ? await DictionaryService.fetchSRSToday(activeFilters)
                        : await DictionaryService.fetchSRSToday();
                    setTotalDictionarySize(sessionData.totalDictionarySize);
                    const freshWords = sessionData.cards || [];
                    const wordsMap = new Map(freshWords.map(w => [w.id, w]));
                    const savedWordsMap = new Map((state.words || []).map(w => [w.id, w]));

                    const restoredWords = state.wordIds
                        .map(id => wordsMap.get(id) ?? savedWordsMap.get(id))
                        .filter((w): w is DictionaryItem => w !== undefined);

                    if (restoredWords.length > 0) {
                        setReviewWords(restoredWords);
                        initialCardsCount.current = Math.max(state.wordIds.length, restoredWords.length);
                        const restoredGood = (state.goodIds || []).filter(id => Number.isFinite(id));
                        setGoodIds(new Set(restoredGood));
                        setSessionTotal(new Set([...restoredWords.map(w => w.id), ...restoredGood]).size);
                        setRatingsCount(0);
                        setShowCheckpoint(false);
                        checkpointShown.current = false;
                        setCurrentIndex(Math.min(state.currentIndex, restoredWords.length - 1));
                        setAnsweredIds(new Set(state.answeredIds));
                        setCardStartTime(Date.now());
                        setLoading(false);
                        return;
                    }
                }
            }
            await fetchReviewWords(true);
        } catch (error) {
            console.error('Failed to restore session:', error);
            await fetchReviewWords(true);
        }
    }, [fetchReviewWords]);

    useEffect(() => {
        restoreOrFetchSession();
    }, [restoreOrFetchSession]);

    const handleRefresh = useCallback(() => {
        fetchReviewWords(true, filtersRef.current);
    }, [fetchReviewWords]);

    const applyFilters = useCallback((nextFilters: SRSSessionFilters) => {
        setFilters(nextFilters);
        filtersRef.current = nextFilters;
        localStorage.removeItem(SESSION_STORAGE_KEY);
        fetchReviewWords(false, nextFilters);
    }, [fetchReviewWords]);

    const resetFilters = useCallback(() => {
        applyFilters(DEFAULT_SRS_FILTERS);
    }, [applyFilters]);

    const handleFinishEarly = useCallback(() => {
        localStorage.removeItem(SESSION_STORAGE_KEY);
        setShowCheckpoint(false);
        setReviewWords([]);
        setRevealLevel(0);
        setCompletionStage(sessionWords.length > 0 ? 'story' : 'finished');
    }, [sessionWords.length]);

    const handleContinueCheckpoint = useCallback(() => {
        setShowCheckpoint(false);
    }, []);

    const changeCard = useCallback((newIndex: number) => {
        setDirection(newIndex > currentIndex ? 1 : -1);
        setRevealLevel(0);
        setAnswerShownTime(null);
        setCurrentIndex(newIndex);
        setCardStartTime(Date.now());
    }, [currentIndex]);

    const nextCard = useCallback(() => {
        if (currentIndex < reviewWords.length - 1) {
            changeCard(currentIndex + 1);
        }
    }, [currentIndex, reviewWords.length, changeCard]);

    const prevCard = useCallback(() => {
        if (currentIndex > 0) {
            changeCard(currentIndex - 1);
        }
    }, [currentIndex, changeCard]);

    const revealNext = useCallback(() => {
        const currentWord = reviewWords[currentIndex];
        if (!currentWord) return;

        const hasDef = Boolean(currentWord.definition && currentWord.definition.trim());
        const hasTrans = Boolean(currentWord.translatedText && currentWord.translatedText.trim());
        const maxLevel = hasDef ? (hasTrans ? 3 : 2) : (hasTrans ? 2 : 1);

        setRevealLevel(prev => Math.min(prev + 1, maxLevel) as 0 | 1 | 2 | 3);
        if (revealLevel === 0) {
            setAnswerShownTime(Date.now());
        }
    }, [currentIndex, reviewWords, revealLevel]);

    const handleRating = useCallback((rating: Rating) => {
        const word = reviewWords[currentIndex];
        if (!word || inFlightCardIds.current.has(word.id)) return;

        inFlightCardIds.current.add(word.id);

        if (navigator.vibrate) {
            navigator.vibrate(rating === 'again' ? 20 : 10);
        }

        let nextSessionWords = sessionWords;
        const wordText = word.highlightedText || '';
        if (!sessionWords.find(i => i.word === wordText)) {
            nextSessionWords = [
                ...sessionWords,
                {
                    word: wordText,
                    translation: word.translatedText || '',
                    definition: word.definition || '',
                    context: word.context || ''
                }
            ];
            setSessionWords(nextSessionWords);
        }

        const recallEndTime = answerShownTime ?? Date.now();
        const rawElapsedMs = Math.max(0, recallEndTime - cardStartTime);
        const responseTimeMs = normalizeRecallLatencyMs(rawElapsedMs, word);

        const newAnsweredIds = new Set(answeredIds);
        newAnsweredIds.add(word.id);
        const newGoodIds = new Set(goodIds);
        if (rating === 'good') newGoodIds.add(word.id);

        const updatedList = [...reviewWords];
        const currentRef = updatedList[currentIndex];

        updatedList.splice(currentIndex, 1);

        if (rating === 'again') {
            updatedList.push(currentRef);
        }

        setAnsweredIds(newAnsweredIds);
        setGoodIds(newGoodIds);
        setReviewWords(updatedList);
        setRevealLevel(0);
        setAnswerShownTime(null);
        setCardStartTime(Date.now());
        setDirection(1);

        const nextIdx = currentIndex >= updatedList.length
            ? Math.max(0, updatedList.length - 1)
            : currentIndex;
        setCurrentIndex(nextIdx);

        const nextRatingsCount = ratingsCount + 1;
        setRatingsCount(nextRatingsCount);
        if (nextRatingsCount >= SESSION_CHECKPOINT && !checkpointShown.current && updatedList.length > 0) {
            checkpointShown.current = true;
            setShowCheckpoint(true);
        }

        saveSessionState(updatedList, nextIdx, newAnsweredIds, newGoodIds);

        if (updatedList.length === 0) {
            localStorage.removeItem(SESSION_STORAGE_KEY);
            if (nextSessionWords.length > 0) {
                setCompletionStage('story');
            } else {
                setCompletionStage('finished');
            }
        }

        const apiRating = rating === 'again' ? 'forgot' : 'remember';
        DictionaryService.reviewCard2Button(word.id, apiRating, responseTimeMs)
            .then(result => {
                if (rating === 'good' && result && result.repeatInSession) {
                    setReviewWords(prev => {
                        const next = [...prev, result.card || currentRef];
                        saveSessionState(next, nextIdx, newAnsweredIds, newGoodIds);
                        return next;
                    });
                    setCompletionStage(prev => (prev !== 'learning' ? 'learning' : prev));
                }
            })
            .catch(error => {
                console.error('Review card background sync failed:', error);
            })
            .finally(() => {
                inFlightCardIds.current.delete(word.id);
            });
    }, [
        reviewWords,
        currentIndex,
        cardStartTime,
        answerShownTime,
        answeredIds,
        goodIds,
        ratingsCount,
        saveSessionState,
        sessionWords
    ]);

    const handleBatchRating = useCallback((cardIds: number[], rating: Rating, explicitResponseTimeMs?: number) => {
        const uniqueIds = Array.from(new Set(cardIds));
        const ratedCards = uniqueIds
            .map(id => reviewWords.find(w => w.id === id))
            .filter((w): w is DictionaryItem => Boolean(w && !inFlightCardIds.current.has(w.id)));

        if (ratedCards.length === 0) return;

        ratedCards.forEach(card => inFlightCardIds.current.add(card.id));

        if (navigator.vibrate) {
            navigator.vibrate(rating === 'again' ? 20 : 10);
        }

        let nextSessionWords = [...sessionWords];
        for (const word of ratedCards) {
            const wordText = word.highlightedText || '';
            if (wordText && !nextSessionWords.find(i => i.word === wordText)) {
                nextSessionWords = [
                    ...nextSessionWords,
                    {
                        word: wordText,
                        translation: word.translatedText || '',
                        definition: word.definition || '',
                        context: word.context || ''
                    }
                ];
            }
        }
        if (nextSessionWords.length !== sessionWords.length) {
            setSessionWords(nextSessionWords);
        }

        const ratedIdSet = new Set(ratedCards.map(c => c.id));
        const newAnsweredIds = new Set(answeredIds);
        const newGoodIds = new Set(goodIds);
        for (const card of ratedCards) {
            newAnsweredIds.add(card.id);
            if (rating === 'good') {
                newGoodIds.add(card.id);
            }
        }

        const updatedList = reviewWords.filter(w => !ratedIdSet.has(w.id));
        if (rating === 'again') {
            updatedList.push(...ratedCards);
        }

        setAnsweredIds(newAnsweredIds);
        setGoodIds(newGoodIds);
        setReviewWords(updatedList);
        setRevealLevel(0);
        setAnswerShownTime(null);
        setCardStartTime(Date.now());
        setDirection(1);

        const nextIdx = currentIndex >= updatedList.length
            ? Math.max(0, updatedList.length - 1)
            : currentIndex;
        setCurrentIndex(nextIdx);

        const nextRatingsCount = ratingsCount + ratedCards.length;
        setRatingsCount(nextRatingsCount);
        if (nextRatingsCount >= SESSION_CHECKPOINT && !checkpointShown.current && updatedList.length > 0) {
            checkpointShown.current = true;
            setShowCheckpoint(true);
        }

        saveSessionState(updatedList, nextIdx, newAnsweredIds, newGoodIds);

        if (updatedList.length === 0) {
            localStorage.removeItem(SESSION_STORAGE_KEY);
            if (nextSessionWords.length > 0) {
                setCompletionStage('story');
            } else {
                setCompletionStage('finished');
            }
        }

        const rawElapsedMs = Math.max(0, (answerShownTime ?? Date.now()) - cardStartTime);
        const apiRating = rating === 'again' ? 'forgot' : 'remember';

        ratedCards.forEach(card => {
            const responseTimeMs = typeof explicitResponseTimeMs === 'number'
                ? Math.max(MIN_NORMALIZED_RECALL_MS, Math.round(explicitResponseTimeMs))
                : normalizeRecallLatencyMs(rawElapsedMs, card);

            DictionaryService.reviewCard2Button(card.id, apiRating, responseTimeMs)
                .then(result => {
                    if (rating === 'good' && result && result.repeatInSession) {
                        setReviewWords(prev => {
                            if (prev.some(item => item.id === card.id)) {
                                return prev;
                            }
                            const next = [...prev, result.card || card];
                            saveSessionState(next, nextIdx, newAnsweredIds, newGoodIds);
                            return next;
                        });
                        setCompletionStage(prev => (prev !== 'learning' ? 'learning' : prev));
                    }
                })
                .catch(error => {
                    console.error('Batch review card background sync failed:', error);
                })
                .finally(() => {
                    inFlightCardIds.current.delete(card.id);
                });
        });
    }, [
        reviewWords,
        currentIndex,
        cardStartTime,
        answerShownTime,
        answeredIds,
        goodIds,
        ratingsCount,
        saveSessionState,
        sessionWords
    ]);

    const isCardInFlight = useCallback((id: number): boolean => {
        return inFlightCardIds.current.has(id);
    }, []);

    return {
        reviewWords,
        currentWord: reviewWords[currentIndex],
        currentIndex,
        revealLevel,
        loading,
        totalDictionarySize,
        initialCardsCount: initialCardsCount.current,
        goodIds,
        sessionTotal,
        ratingsCount,
        showCheckpoint,
        direction,
        answeredIds,
        sessionWords,
        completionStage,
        filters,
        hasActiveFilters: hasActiveSrsFilters(filters),
        isCardInFlight,
        handleRating,
        handleBatchRating,
        revealNext,
        changeCard,
        nextCard,
        prevCard,
        handleRefresh,
        handleFinishEarly,
        handleContinueCheckpoint,
        applyFilters,
        resetFilters,
        setCompletionStage,
        setRevealLevel,
        setSessionWords,
    };
};

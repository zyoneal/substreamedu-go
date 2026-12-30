import { RepeatRef, reviewId, useReviewSync } from './useReviewSync';
import { account, Review } from '../../../services/reviewQueue';
import { useState, useRef, useCallback, useEffect, useLayoutEffect } from 'react';
import { DictionaryService, ReviewOutlook, SRSSessionFilters, SRSItemKind } from '../../../services/DictionaryService';
import { SessionWord } from '../utils/storyHighlightUtils';
import {
    DEFAULT_SRS_FILTERS, getFilterKey, hasActiveSrsFilters, openDeck, readSavedSession,
    SESSION_STORAGE_KEY, sessionKey, StoredSessionState,
} from './savedSession';

export { DEFAULT_SRS_FILTERS, getFilterKey, hasActiveSrsFilters, SESSION_STORAGE_KEY };

export interface DictionaryItem {
    id: number;
    resourceName: string;
    timestampSec?: number | null;
    sourceUrl?: string | null;
    highlightedText: string | null;
    translatedText: string | null;
    context: string | null;
    note: string | null;
    definition: string | null;
    imageUrl: string | null;
    transcription: string | null;
    totalReviews?: number;
    repetitionLevel: number;
    interval: number;
    easeFactor: number;
    nextRepetitionDate: string;
    isLeech?: boolean;
    cardType?: number;
    status?: string;
}

export type Rating = 'again' | 'good';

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

export interface UseFlashcardsSessionReturn {
    reviewWords: DictionaryItem[];
    currentWord?: DictionaryItem;
    currentIndex: number;
    revealLevel: 0 | 1 | 2 | 3;
    loading: boolean;
    loadFailed: boolean;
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
    sync: ReturnType<typeof useReviewSync>;
    handleRating: (rating: Rating) => void;
    nextLearningDue?: string;
    nextProductionDate?: string;
    firstGood: number;
    /** What is left for today, or null until the server has counted it after the last answer. */
    outlook: ReviewOutlook | null;
    retryReady: boolean;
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

export const useFlashcardsSession = (practicing = false): UseFlashcardsSessionReturn => {
    const [filters, setFilters] = useState<SRSSessionFilters>(readInitialFiltersFromUrl);
    const filtersRef = useRef<SRSSessionFilters>(filters);
    filtersRef.current = filters;

    const [reviewWords, setReviewWords] = useState<DictionaryItem[]>([]);
    const [currentIndex, setCurrentIndex] = useState(0);
    const [revealLevel, setRevealLevel] = useState<0 | 1 | 2 | 3>(0);
    const [loadFailed, setLoadFailed] = useState(false);
    const [loading, setLoading] = useState(true);
    const [totalDictionarySize, setTotalDictionarySize] = useState<number | null>(null);
    const initialCardsCount = useRef<number>(0);
    const [goodIds, setGoodIds] = useState<Set<number>>(new Set());
    const [sessionTotal, setSessionTotal] = useState(0);
    const [nextProductionDate, setNextProductionDate] = useState<string>();
    const [nextLearningDue, setNextLearningDue] = useState<string>();
    const [retryReady, setRetryReady] = useState(false);
    const [outlook, setOutlook] = useState<ReviewOutlook | null>(null);
    const [firstGood, setFirstGood] = useState(0);
    const [ratingsCount, setRatingsCount] = useState(0);
    const [showCheckpoint, setShowCheckpoint] = useState(false);
    const checkpointShown = useRef(false);
    const [direction, setDirection] = useState(0);
    const [sessionId] = useState(() => Date.now().toString());
    const [answeredIds, setAnsweredIds] = useState<Set<number>>(new Set());
    const [cardStartTime, setCardStartTime] = useState<number>(Date.now());
    const [answerShownTime, setAnswerShownTime] = useState<number | null>(null);

    const [sessionWords, setSessionWords] = useState<SessionWord[]>([]);
    const snapshot = useRef('');
    const repeatRefs = useRef(new Map<number, RepeatRef>());
    const clearSnapshot = useCallback(() => {
        try { sessionStorage.removeItem(snapshot.current); } catch { /* optional session cache */ }
    }, []);
    const [completionStage, setCompletionStage] = useState<'learning' | 'story' | 'finished'>('learning');

    const saveSessionState = useCallback((
        words: DictionaryItem[],
        index: number,
        answered: Set<number>,
        good: Set<number>,
        progress: Pick<StoredSessionState, 'firstGood' | 'sessionWords' | 'ratingsCount' | 'checkpoint' | 'checkpointOpen'>
    ) => {
        const state: StoredSessionState = {
            sessionId,
            filterKey: getFilterKey(filtersRef.current),
            wordIds: words.map(w => w.id),
            repeats: Array.from(repeatRefs.current.values()),
            currentIndex: index,
            answeredIds: Array.from(answered),
            goodIds: Array.from(good),
            ...progress,
            startTime: Date.now()
        };
        try { sessionStorage.setItem(snapshot.current, JSON.stringify(state)); }
        catch { clearSnapshot(); }
    }, [sessionId, clearSnapshot]);

    const fetchReviewWords = useCallback(async (forceRefresh = false, activeFilters: SRSSessionFilters = filtersRef.current) => {
        setLoading(true);
        try {
            if (forceRefresh) {
                await DictionaryService.refreshSRSSession();
            }
            const data = hasActiveSrsFilters(activeFilters)
                ? await DictionaryService.fetchSRSToday(activeFilters)
                : await DictionaryService.fetchSRSToday();
            setLoadFailed(false);
            const cards = data.cards || [];
            repeatRefs.current.clear();
            setReviewWords(cards);
            initialCardsCount.current = cards.length;
            setGoodIds(new Set());
            setSessionTotal(cards.length);
            setFirstGood(0);
            setNextLearningDue(data.nextLearningDue);
            setNextProductionDate(data.nextProductionDate);
            setOutlook(cards.length ? null : data);
            setRetryReady(false);
            setRatingsCount(0);
            setShowCheckpoint(false);
            checkpointShown.current = false;
            setTotalDictionarySize(data.totalDictionarySize);
            setAnsweredIds(new Set());
            setCurrentIndex(0);
            setRevealLevel(0);
            setAnswerShownTime(null);
            setCardStartTime(Date.now());

            clearSnapshot();
            setSessionWords([]);
            setCompletionStage('learning');
        } catch (error) {
            setLoadFailed(true);
            console.error('Failed to fetch review words:', error);
        } finally {
            setLoading(false);
        }
    }, [clearSnapshot]);

    const restoreOrFetchSession = useCallback(async (recovered?: RepeatRef[]) => {
        setLoading(true);
        const filters = filtersRef.current;
        const user = account();
        snapshot.current = sessionKey(user);
        let state: StoredSessionState | undefined;
        try {
            localStorage.removeItem(SESSION_STORAGE_KEY);
            const previous = sessionStorage.getItem(SESSION_STORAGE_KEY);
            if (previous && previous !== snapshot.current && previous.startsWith(SESSION_STORAGE_KEY + ':')) {
                sessionStorage.removeItem(previous);
            }
            sessionStorage.setItem(SESSION_STORAGE_KEY, snapshot.current);
            state = readSavedSession(user, filters);
        } catch { clearSnapshot(); }

        if (!state && !recovered) return fetchReviewWords(true);
        const refs = new Map((state?.repeats || []).map(item => [item.id, item]));
        for (const item of recovered || []) {
            if ((refs.get(item.id)?.expectedReviews ?? -1) < item.expectedReviews) refs.set(item.id, item);
        }
        const { cards, totalDictionarySize, repeats, nextLearningDue, nextProductionDate, ...left } = await openDeck(user, filters, recovered ? undefined : state?.wordIds, refs.values());
        repeatRefs.current = repeats;
        const index = Math.max(0, Math.min(state?.currentIndex || 0, cards.length - 1));
        const good = new Set(state?.goodIds || []);
        const answered = new Set(state?.answeredIds || []);
        setReviewWords(cards);
        setNextLearningDue(nextLearningDue);
        setNextProductionDate(nextProductionDate);
        setOutlook(cards.length ? null : { ...left, remainingToday: left.remainingToday ?? 0 });
        setRetryReady(false);
        setTotalDictionarySize(totalDictionarySize);
        initialCardsCount.current = cards.length;
        setGoodIds(good);
        setAnsweredIds(answered);
        setSessionTotal(new Set([...cards.map(card => card.id), ...Array.from(answered)]).size);
        const progress = {
            firstGood: state?.firstGood ?? good.size, sessionWords: state?.sessionWords ?? [],
            checkpointOpen: Boolean(state?.checkpointOpen && cards.length),
            ratingsCount: state?.ratingsCount ?? answered.size, checkpoint: state?.checkpoint ?? false,
        };
        setFirstGood(progress.firstGood);
        setSessionWords(progress.sessionWords);
        setRatingsCount(progress.ratingsCount);
        checkpointShown.current = progress.checkpoint;
        setShowCheckpoint(progress.checkpointOpen);
        setCurrentIndex(index);
        setRevealLevel(0);
        setAnswerShownTime(null);
        setCardStartTime(Date.now());
        if (cards.length) saveSessionState(cards, index, answered, good, progress);
        else clearSnapshot();
        setLoading(false);
    }, [clearSnapshot, fetchReviewWords, saveSessionState]);

    const sync = useReviewSync(restoreOrFetchSession, clearSnapshot);

    // A deadline is an opportunity to re-query, never permission to score
    // locally. Keep an open story or dialogue in place until the learner opts in.
    useEffect(() => {
        if (!nextLearningDue || loading || practicing || sync.status !== 'idle' || retryReady) return;
        let active = true;
        const timer = window.setTimeout(async () => {
            if (!reviewWords.length) {
                setRetryReady(true);
                return;
            }
            try {
                const data = await DictionaryService.fetchSRSToday(filters);
                if (!active) return;
                const scheduled = data.cards.filter(card => card.status === 'learning'
                    && !reviewWords.some(w => w.id === card.id));
                setNextLearningDue(data.nextLearningDue);
                if (scheduled.length) {
                    setReviewWords([...reviewWords, ...scheduled]);
                    setSessionTotal(count => count + scheduled.filter(card => !answeredIds.has(card.id)).length);
                }
            } catch {
                if (active) setRetryReady(true);
            }
        }, Math.max(500, Date.parse(nextLearningDue) - Date.now() + 300));
        return () => { active = false; window.clearTimeout(timer); };
    }, [nextLearningDue, loading, practicing, sync.status, filters, reviewWords, answeredIds, retryReady]);

    // The deck was counted before its cards were answered, so ask again at the end.
    const sessionDone = completionStage !== 'learning';
    useEffect(() => {
        if (!sessionDone) return;
        let active = true;
        DictionaryService.fetchSRSToday(filters).then(data => {
            if (!active) return;
            setOutlook({ remainingToday: data.remainingToday ?? data.cards.length, forgottenWords: data.forgottenWords });
            setNextLearningDue(data.nextLearningDue);
            setNextProductionDate(data.nextProductionDate);
        }, () => { if (active) setOutlook({}); });
        return () => { active = false; };
    }, [sessionDone, filters]);

    // Start counting when a card is visible. Switching exercise or pausing
    // after a block must not become part of the next recall time.
    useLayoutEffect(() => {
        if (loading || practicing || showCheckpoint || answerShownTime !== null) return;
        let hiddenAt = document.hidden ? Date.now() : null;
        const onVisibility = () => {
            const now = Date.now();
            if (document.hidden) hiddenAt = now;
            else if (hiddenAt !== null) {
                const pause = now - hiddenAt;
                setCardStartTime(start => start + pause);
                hiddenAt = null;
            }
        };
        setCardStartTime(Date.now());
        document.addEventListener('visibilitychange', onVisibility);
        return () => document.removeEventListener('visibilitychange', onVisibility);
    }, [loading, practicing, showCheckpoint, answerShownTime, currentIndex, reviewWords[currentIndex]?.id]);

    const handleRefresh = useCallback(() => {
        fetchReviewWords(true, filtersRef.current);
    }, [fetchReviewWords]);

    const applyFilters = useCallback((nextFilters: SRSSessionFilters) => {
        setFilters(nextFilters);
        filtersRef.current = nextFilters;
        clearSnapshot();
        fetchReviewWords(false, nextFilters);
    }, [fetchReviewWords, clearSnapshot]);

    const resetFilters = useCallback(() => {
        applyFilters(DEFAULT_SRS_FILTERS);
    }, [applyFilters]);

    const handleFinishEarly = useCallback(() => {
        clearSnapshot();
        setShowCheckpoint(false);
        setReviewWords([]);
        setRevealLevel(0);
        setCompletionStage(sessionWords.length > 0 ? 'story' : 'finished');
    }, [sessionWords.length, clearSnapshot]);

    const handleContinueCheckpoint = useCallback(() => {
        setShowCheckpoint(false);
        saveSessionState(reviewWords, currentIndex, answeredIds, goodIds, {
            firstGood, sessionWords, ratingsCount, checkpoint: true, checkpointOpen: false,
        });
    }, [saveSessionState, reviewWords, currentIndex, answeredIds, goodIds, firstGood, sessionWords, ratingsCount]);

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

    const handleBatchRating = useCallback((cardIds: number[], rating: Rating) => {
        const uniqueIds = Array.from(new Set(cardIds));
        const ratedCards = uniqueIds
            .map(id => reviewWords.find(w => w.id === id))
            .filter((w): w is DictionaryItem => Boolean(w));

        if (ratedCards.length === 0) return;

        const elapsed = Math.max(0, (answerShownTime ?? Date.now()) - cardStartTime);
        const batch: Review[] = ratedCards.map(card => ({
            id: card.id,
            reviewId: reviewId(),
            expectedReviews: card.totalReviews ?? -1,
            rating: rating === 'again' ? 'forgot' : 'remember',
            responseTimeMs: Math.min(2147483647, Math.max(1, Math.round(normalizeRecallLatencyMs(elapsed, card)))),
        }));
        sync.submit(batch, (repeat, deadline) => {
            if (deadline) {
                setNextLearningDue(previous => !previous || Date.parse(deadline) < Date.parse(previous) ? deadline : previous);
            }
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

            for (const { id, reviewId, expectedReviews } of batch) {
                if (repeat.has(id)) repeatRefs.current.set(id, { id, reviewId, expectedReviews });
                else repeatRefs.current.delete(id);
            }
            const updatedList = reviewWords.filter(w => !ratedIdSet.has(w.id));
            for (const card of ratedCards) {
                if (repeat.has(card.id)) updatedList.push({ ...card, totalReviews: card.totalReviews! + 1 });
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
            const checkpointOpen = nextRatingsCount >= SESSION_CHECKPOINT && !checkpointShown.current && updatedList.length > 0;
            if (checkpointOpen) {
                checkpointShown.current = true;
                setShowCheckpoint(true);
            }

            const nextFirstGood = firstGood + (rating === 'good'
                ? ratedCards.filter(card => !answeredIds.has(card.id) && card.status !== 'learning').length : 0);
            setFirstGood(nextFirstGood);
            saveSessionState(updatedList, nextIdx, newAnsweredIds, newGoodIds, {
                firstGood: nextFirstGood, sessionWords: nextSessionWords,
                ratingsCount: nextRatingsCount, checkpoint: checkpointShown.current, checkpointOpen,
            });

            if (updatedList.length === 0) {
                clearSnapshot();
                if (nextSessionWords.length > 0) {
                    setCompletionStage(deadline ? 'finished' : 'story');
                } else {
                    setCompletionStage('finished');
                }
            }
        });
    }, [
        reviewWords,
        currentIndex,
        cardStartTime,
        answerShownTime,
        answeredIds,
        goodIds,
        ratingsCount, firstGood,
        saveSessionState,
        sessionWords,
        sync,
        clearSnapshot
    ]);

    const handleRating = useCallback((rating: Rating) => {
        const card = reviewWords[currentIndex];
        if (card) handleBatchRating([card.id], rating);
    }, [currentIndex, reviewWords, handleBatchRating]);

    return {
        reviewWords,
        currentWord: reviewWords[currentIndex],
        currentIndex,
        revealLevel,
        loading,
        loadFailed,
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
        sync,
        handleRating,
        firstGood, nextLearningDue, nextProductionDate, outlook, retryReady,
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

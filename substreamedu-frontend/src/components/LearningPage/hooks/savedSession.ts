import { DictionaryService, SRSSessionFilters } from '../../../services/DictionaryService';
import { account, AccountChanged } from '../../../services/reviewQueue';
import type { DictionaryItem } from './useFlashcardsSession';
import type { RepeatRef } from './useReviewSync';

export const SESSION_STORAGE_KEY = 'srs_session_state';
export const sessionKey = (user: string | null) => SESSION_STORAGE_KEY + ':' + user;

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

export interface StoredSessionState {
    sessionId: string;
    filterKey?: string;
    wordIds: number[];
    repeats?: RepeatRef[];
    currentIndex: number;
    answeredIds: number[];
    goodIds?: number[];
    startTime: number;
}

/** The session this tab left open today with the same filters. Throws when it cannot be read. */
export function readSavedSession(user: string | null, filters: SRSSessionFilters): StoredSessionState | undefined {
    const raw = sessionStorage.getItem(sessionKey(user));
    if (!raw) return undefined;
    const saved: StoredSessionState = JSON.parse(raw);
    const isToday = new Date(saved.startTime).toDateString() === new Date(Date.now()).toDateString();
    return isToday && saved.filterKey === getFilterKey(filters) ? saved : undefined;
}

export interface OpenDeck {
    cards: DictionaryItem[];
    totalDictionarySize: number;
    /** Cards to repeat in this session, confirmed by the server. */
    repeats: Map<number, RepeatRef>;
}

/** The cards an open session still holds. Practice and the dashboard both take them from here, so they show the same number. */
export async function openDeck(
    user: string | null, filters: SRSSessionFilters, wordIds: number[] | undefined, refs: Iterable<RepeatRef>
): Promise<OpenDeck> {
    const data = hasActiveSrsFilters(filters)
        ? await DictionaryService.fetchSRSToday(filters)
        : await DictionaryService.fetchSRSToday();
    // Today's deck excludes cards already reviewed today. Restore those only
    // when their last receipt still matches the current card on the server.
    const words = new Map<number, DictionaryItem>(data.cards.map(card => [card.id, card]));
    const repeats = new Map<number, RepeatRef>();
    for (const item of Array.from(refs)) {
        if (user !== account()) throw new AccountChanged();
        const card = await DictionaryService.fetchReviewRepeat(item.id, item.reviewId, item.expectedReviews);
        if (card) {
            words.set(item.id, card);
            repeats.set(item.id, item);
        }
    }
    if (user !== account()) throw new AccountChanged();
    const cards = (wordIds || []).map(id => words.get(id)).filter((word): word is DictionaryItem => Boolean(word));
    return { cards: cards.length ? cards : Array.from(words.values()), totalDictionarySize: data.totalDictionarySize, repeats };
}

/** What «Start» on the dashboard opens when a session was left halfway, or null when a new deck will be made. */
export async function savedDeck(): Promise<OpenDeck | null> {
    const user = account();
    if (!user) return null;
    const saved = readSavedSession(user, DEFAULT_SRS_FILTERS);
    return saved ? openDeck(user, DEFAULT_SRS_FILTERS, saved.wordIds, saved.repeats || []) : null;
}

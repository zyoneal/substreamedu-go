import { GuestLimitService, PendingSaveWord } from '../../../services/GuestLimitService';

export interface GuestMiniCard {
    id: string;
    word: string;
    translation: string;
    definition: string;
    context: string;
    sourceLabel: string;
    isFromGuestSelection: boolean;
    videoUrl?: string;
    timecode?: number;
}

export interface GuestMiniSessionState {
    deck: GuestMiniCard[];
    queueIds: string[];
    recalledIds: string[];
    attempts: number;
}

const GUEST_SESSION_STORAGE_KEY = 'substreamedu_guest_mini_session_v1';

export const CURATED_GUEST_CARDS: GuestMiniCard[] = [
    {
        id: 'curated_call_it_a_day',
        word: 'call it a day',
        translation: 'finish for today',
        definition: 'To stop working on something for the rest of the day.',
        context: "We've been rehearsing for four hours — let's call it a day.",
        sourceLabel: 'Curated Demo Scene',
        isFromGuestSelection: false,
    },
    {
        id: 'curated_resilient',
        word: 'resilient',
        translation: 'able to bounce back',
        definition: 'Able to recover quickly from difficult conditions.',
        context: 'An idea is like a resilient parasite once it takes hold.',
        sourceLabel: 'Curated Demo Scene',
        isFromGuestSelection: false,
    },
    {
        id: 'curated_perspective',
        word: 'perspective',
        translation: 'point of view',
        definition: 'A particular attitude toward or way of regarding something.',
        context: 'Hearing the story from her perspective changed everything.',
        sourceLabel: 'Curated Demo Scene',
        isFromGuestSelection: false,
    },
];

const normalizePhrase = (text: string): string => text.trim().toLowerCase().replace(/\s+/g, ' ');

// A demo saved before sign-in comes back under a guest_selection_* id.
export function demoCardId(card: GuestMiniCard): string | undefined {
    if (!card.isFromGuestSelection) return card.id;
    return CURATED_GUEST_CARDS.find(example =>
        example.sourceLabel === card.sourceLabel && example.context === card.context &&
        normalizePhrase(example.word) === normalizePhrase(card.word)
    )?.id;
}

/**
 * Builds a deduplicated local deck starting with the guest's highlighted phrase
 * (if present in GuestLimitService), followed by curated context examples.
 */
export function buildGuestMiniDeck(pending?: PendingSaveWord | null): GuestMiniCard[] {
    const deck: GuestMiniCard[] = [];
    const seen = new Set<string>();

    if (pending && pending.highlightedText?.trim()) {
        const key = normalizePhrase(pending.highlightedText);
        seen.add(key);
        deck.push({
            id: `guest_selection_${key}`,
            word: pending.highlightedText.trim(),
            translation: (pending.translation || '').trim(),
            definition: (pending.definition || '').trim() || 'Highlighted from your video session.',
            context: (pending.context || pending.highlightedText).trim(),
            sourceLabel: pending.resourceName || 'Your Selected Scene',
            isFromGuestSelection: true,
            videoUrl: pending.videoUrl,
            timecode: pending.timecode,
        });
    }

    for (const card of CURATED_GUEST_CARDS) {
        const key = normalizePhrase(card.word);
        if (seen.has(key)) continue;
        seen.add(key);
        deck.push(card);
    }

    return deck;
}

// Locale changes must preserve the queue, but a changed guest draft starts a new session.
function deckIdentity(deck: GuestMiniCard[]) {
    return JSON.stringify(deck.map(card => demoCardId(card) ? { ...card, translation: '' } : card));
}

export function loadGuestMiniSession(pending?: PendingSaveWord | null): GuestMiniSessionState {
    const freshDeck = buildGuestMiniDeck(pending);
    try {
        const raw = sessionStorage.getItem(GUEST_SESSION_STORAGE_KEY);
        if (raw) {
            const parsed: GuestMiniSessionState = JSON.parse(raw);
            if (Array.isArray(parsed.deck) && Array.isArray(parsed.queueIds) && Array.isArray(parsed.recalledIds)) {
                // A matching word can come from a different scene or from the demo.
                // Reuse progress only for the same deck. Render the current source data.
                const ids = new Set(freshDeck.map(card => card.id));
                const savedIds = [...parsed.queueIds, ...parsed.recalledIds];
                if (deckIdentity(parsed.deck) === deckIdentity(freshDeck) &&
                    savedIds.length === ids.size && new Set(savedIds).size === ids.size &&
                    savedIds.every(id => ids.has(id))) {
                    return { ...parsed, deck: freshDeck };
                }
                clearGuestMiniSession();
            }
        }
    } catch {
        // Fallback to fresh local session when storage is unavailable.
    }

    return {
        deck: freshDeck,
        queueIds: freshDeck.map((c) => c.id),
        recalledIds: [],
        attempts: 0,
    };
}

export function persistGuestMiniSession(state: GuestMiniSessionState): void {
    try {
        sessionStorage.setItem(GUEST_SESSION_STORAGE_KEY, JSON.stringify(state));
    } catch {
        // Non-fatal in private browsing / restricted storage.
    }
}

export function clearGuestMiniSession(): void {
    try {
        sessionStorage.removeItem(GUEST_SESSION_STORAGE_KEY);
    } catch {
        // Non-fatal.
    }
}

export function rateGuestCard(state: GuestMiniSessionState, cardId: string, rating: 'remember' | 'forgot'): GuestMiniSessionState {
    const remaining = state.queueIds.filter((id) => id !== cardId);
    const nextQueue = rating === 'forgot' ? [...remaining, cardId] : remaining;
    const recalledSet = new Set(state.recalledIds);
    if (rating === 'remember') {
        recalledSet.add(cardId);
    }
    const nextState: GuestMiniSessionState = {
        deck: state.deck,
        queueIds: nextQueue,
        recalledIds: Array.from(recalledSet),
        attempts: state.attempts + 1,
    };
    persistGuestMiniSession(nextState);
    return nextState;
}

/**
 * Explicit duplicate-safe transfer rule before navigating to login:
 * - Never overwrite an existing user-highlighted video phrase in GuestLimitService.
 * - If no video draft exists, stage the first recalled demo card so post-login
 *   auto-save transfers it once (server deduplicates via alreadyExists).
 */
export function stageGuestProgressForTransfer(state: GuestMiniSessionState): { transferredWord: string | null; preservedExisting: boolean } {
    const existing = GuestLimitService.getPendingSaveWord();
    if (existing && existing.highlightedText?.trim()) {
        const demo = state.deck.find(card => card.isFromGuestSelection && demoCardId(card) &&
            card.sourceLabel === existing.resourceName && card.context === existing.context &&
            card.word === existing.highlightedText.trim());
        if (demo && demo.translation !== existing.translation) {
            GuestLimitService.setPendingSaveWord({ ...existing, translation: demo.translation });
        }
        return { transferredWord: existing.highlightedText.trim(), preservedExisting: true };
    }

    const firstRecalledId = state.recalledIds[0];
    const target = state.deck.find((c) => c.id === firstRecalledId) || state.deck[0];
    if (!target) {
        return { transferredWord: null, preservedExisting: false };
    }

    GuestLimitService.setPendingSaveWord({
        resourceName: target.sourceLabel,
        highlightedText: target.word,
        context: target.context,
        translation: target.translation,
        definition: target.definition,
        videoUrl: target.videoUrl,
        timecode: target.timecode,
        returnUrl: '/learning',
    });

    return { transferredWord: target.word, preservedExisting: false };
}

import { QueryClient, useQuery, useMutation, useQueryClient, UseMutationOptions } from '@tanstack/react-query';
import { DictionaryService } from '../services/DictionaryService';
import { savePersonalWord } from '../services/PersonalWordService';
import { AuthService } from '../services/AuthService';
import { GuestLimitService } from '../services/GuestLimitService';
import { AnalyticsService } from '../services/AnalyticsService';

export const useDictionaryResources = () => {
    return useQuery({
        queryKey: ['dictionaryResources'],
        queryFn: DictionaryService.fetchDictionaryResources,
        staleTime: 1000 * 60 * 10, 
    });
};

export const useDictionaryItems = (resourceName: string, enabled: boolean = true) => {
    return useQuery({
        queryKey: ['dictionaryItems', resourceName],
        queryFn: () => DictionaryService.fetchDictionaryItemsByResourceName(resourceName),
        enabled: !!resourceName && enabled,
    });
};


export const useReviewWords = () => {
    return useQuery({
        queryKey: ['reviewWords'],
        queryFn: () => DictionaryService.fetchSRSToday(),
        enabled: !!AuthService.getUserEmail(),
    });
};

export const useUserDictionaryItems = () => {
    return useQuery({
        queryKey: ['dictionaryItems', 'user'],
        queryFn: DictionaryService.fetchDictionaryItemsByUser,
        staleTime: 1000 * 60 * 10,
        enabled: !!AuthService.getUserEmail(),
    });
};


const lightKey = (user: string | null) => ['dictionaryItems', 'user', 'light', user] as const;
type LightItem = Awaited<ReturnType<typeof DictionaryService.fetchDictionaryItemsLight>>[number];

export const useUserDictionaryItemsLight = () => {
    const user = AuthService.getUserEmail();
    return useQuery({
        queryKey: lightKey(user),
        queryFn: DictionaryService.fetchDictionaryItemsLight,
        staleTime: 1000 * 60 * 10,
        enabled: !!user,
    });
};

// The save returns the recognition card. Keep the light view small and preserve its original freshness window.
function updateStudyDictionary(client: QueryClient, user: string | null, saved: LightItem) {
    const key = lightKey(user);
    const cache = client.getQueryState<LightItem[]>(key);
    // An initial in-flight query would otherwise be reused by invalidateQueries and return pre-save data.
    if (cache?.fetchStatus === 'fetching' && !cache.data) {
        void client.cancelQueries({ queryKey: key, exact: true });
    }
    if (!user || !cache?.data || cache.status !== 'success' || cache.isInvalidated || cache.fetchStatus !== 'idle'
        || !saved.highlightedText || typeof saved.translatedText !== 'string' || typeof saved.definition !== 'string'
        || saved.cardType === 1) return false;

    const { id, highlightedText, translatedText, definition, status, cardType } = saved;
    const index = cache.data.findIndex(item => item.id === id);
    const current = cache.data[index];
    const item: LightItem = { id, highlightedText, translatedText, definition, status, cardType };
    // The POST does not include the repetition level of an existing card.
    if (current?.repetitionLevel !== undefined) item.repetitionLevel = current.repetitionLevel;
    const next = cache.data.slice();
    next[index < 0 ? next.length : index] = item;
    client.setQueryData(key, next, { updatedAt: cache.dataUpdatedAt });
    return true;
}

export interface SaveWordData {
    resourceName: string;
    highlightedText: string;
    context: string;
    extendedContext?: string;
    translation: string | null;
    note: string;
    transcription: string | null;
    definition: string | null;
    imageUrl: string | null;
    timestampSec?: number;
    sourceUrl?: string;
}

export interface SaveWordContext {
    provisionalId?: number;
    owner?: string | null;
}

export const useSaveWord = (
    options?: UseMutationOptions<any, any, SaveWordData, SaveWordContext>
) => {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: (data: SaveWordData) => {
            if (!AuthService.getUserEmail()) {
                const returnUrl = typeof window !== 'undefined' ? (window.location.pathname + window.location.search) : undefined;

                GuestLimitService.setPendingSaveWord({
                    resourceName: data.resourceName,
                    highlightedText: data.highlightedText,
                    context: data.context,
                    extendedContext: data.extendedContext,
                    translation: data.translation || '',
                    note: data.note,
                    transcription: data.transcription || undefined,
                    definition: data.definition || undefined,
                    imageUrl: data.imageUrl || undefined,
                    // Snapshot the selected cue, not a later playback position from session storage.
                    videoUrl: data.sourceUrl,
                    timecode: data.timestampSec,
                    returnUrl,
                });

                GuestLimitService.triggerGuestSavePrompt();
                AnalyticsService.trackSaveWord({ status: 'guest_blocked' });
                throw new Error('GUEST_SAVE_REQUIRES_LOGIN');
            }
            return savePersonalWord(data);
        },
        onSuccess: (data, variables, context, mutation) => {
            const user = context?.owner ?? null;
            const updated = updateStudyDictionary(queryClient, user, data);
            options?.onSuccess?.(data, variables, context, mutation);
            queryClient.invalidateQueries({
                queryKey: ['dictionaryItems'],
                predicate: ({ queryKey }) => !(updated && queryKey[2] === 'light' && queryKey[3] === user),
            });
            queryClient.invalidateQueries({ queryKey: ['dictionaryResources'] });
        },
        onError: (err, variables, context, mutation) => {
            const status = (err as any)?.status || (err as any)?.response?.status;
            const message = ((err as any)?.message || (err as any)?.response?.data?.message || '').toLowerCase();
            if (status === 403 || message.includes('save limit') || message.includes('word save')) {
                window.dispatchEvent(new CustomEvent('substreamedu:premium_limit_reached', { detail: { type: 'save' } }));
            }
            options?.onError?.(err, variables, context, mutation);
            if (err?.message !== 'GUEST_SAVE_REQUIRES_LOGIN') console.error("Mutation failed", err);
        },

        onMutate: async (word, mutation) => {
            const owner = AuthService.getUserEmail();
            const local = await options?.onMutate?.(word, mutation);
            return { ...local, owner };
        },
        onSettled: options?.onSettled,
    });
};

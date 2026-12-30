import React from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { DictionaryService } from '../services/DictionaryService';
import { savePersonalWord } from '../services/PersonalWordService';
import { useWordHighlights } from './useWordHighlights';
import { orderedMatches } from '../utils/dictionaryHighlights';
import { useSaveWord, useUserDictionaryItemsLight } from './useDictionary';

jest.mock('../services/AuthService', () => ({ AuthService: { getUserEmail: () => 'reader@example.invalid' } }));
jest.mock('../services/PersonalWordService', () => ({ savePersonalWord: jest.fn() }));
jest.mock('../services/DictionaryService', () => ({ DictionaryService: { fetchDictionaryItemsLight: jest.fn() } }));

const load = DictionaryService.fetchDictionaryItemsLight as jest.Mock;
const save = savePersonalWord as jest.Mock;
const word = { highlightedText: 'turn', translation: 'повернути', context: 'Turn left.', resourceName: 'Film', definition: '', note: '', transcription: null, imageUrl: null };
const confirmed = { id: 44, highlightedText: 'turn', translatedText: 'повернути', definition: '', status: 'new', cardType: 0 };

function setup() {
    const client = new QueryClient();
    const wrapper = ({ children }: React.PropsWithChildren) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
    return renderHook(() => ({ dictionary: useUserDictionaryItemsLight(), mutation: useSaveWord() }), { wrapper }).result;
}

describe('study dictionary after saving', () => {
    beforeEach(() => {
        load.mockReset().mockResolvedValue([]);
        save.mockReset().mockResolvedValue(confirmed);
    });

    it('adds the confirmed entry without downloading the entire dictionary again', async () => {
        const result = setup();
        await waitFor(() => expect(result.current.dictionary.data).toEqual([]));
        await act(async () => { await result.current.mutation.mutateAsync(word); });
        expect(load).toHaveBeenCalledTimes(1);
        await waitFor(() => expect(result.current.dictionary.data).toEqual([confirmed]));
    });

    it('keeps the prepared highlights when the server confirms the same word', async () => {
        const client = new QueryClient();
        const wrapper = ({ children }: React.PropsWithChildren) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
        let confirm!: (data: typeof confirmed) => void;
        save.mockReturnValue(new Promise(resolve => { confirm = resolve; }));
        const { result } = renderHook(() => {
            const { index, onMutate, onSettled } = useWordHighlights();
            return { index, items: useUserDictionaryItemsLight().data, mutation: useSaveWord({ onMutate, onSettled }) };
        }, { wrapper });
        await waitFor(() => expect(client.isFetching()).toBe(0));
        act(() => result.current.mutation.mutate(word));
        await waitFor(() => expect(orderedMatches('Turn left', result.current.index)).toHaveLength(1));
        const preview = result.current.index;
        // The query observer can receive the saved card before React flushes onSettled.
        act(() => { client.setQueriesData({ queryKey: ['dictionaryItems'] }, [confirmed]); });
        await waitFor(() => expect(result.current.items).toEqual([confirmed]));
        expect(result.current.index).toBe(preview);
        await act(async () => { confirm(confirmed); });
        await waitFor(() => expect(result.current.mutation.isSuccess).toBe(true));
        expect(result.current.index).toBe(preview);
    });

    it('updates a duplicate by id, preserving the review tier and other meanings', async () => {
        const other = { ...confirmed, id: 7, translatedText: 'черга' };
        load.mockResolvedValue([other, { ...confirmed, translatedText: 'old', status: 'review', repetitionLevel: 5 }]);
        save.mockResolvedValue({ ...confirmed, status: 'review', alreadyExists: true });
        const result = setup();
        await waitFor(() => expect(result.current.dictionary.data).toHaveLength(2));
        await act(async () => { await result.current.mutation.mutateAsync(word); });
        expect(load).toHaveBeenCalledTimes(1);
        await waitFor(() => expect(result.current.dictionary.data).toEqual([other, { ...confirmed, status: 'review', repetitionLevel: 5 }]));
    });

    it('does not let an initial request started before the save hide the confirmed card', async () => {
        let finish!: (items: unknown[]) => void;
        load.mockReturnValueOnce(new Promise(resolve => { finish = resolve; })).mockResolvedValue([confirmed]);
        const result = setup();
        await waitFor(() => expect(result.current.dictionary.isFetching).toBe(true));
        await act(async () => { await result.current.mutation.mutateAsync(word); });
        await act(async () => { finish([]); });
        await waitFor(() => expect(result.current.dictionary.data).toEqual([confirmed]));
    });

    it('requests authoritative data when a save response contains only the id', async () => {
        save.mockResolvedValue({ id: confirmed.id });
        load.mockResolvedValueOnce([]).mockResolvedValue([confirmed]);
        const result = setup();
        await waitFor(() => expect(result.current.dictionary.data).toEqual([]));
        await act(async () => { await result.current.mutation.mutateAsync(word); });
        await waitFor(() => expect(result.current.dictionary.data).toEqual([confirmed]));
        expect(load).toHaveBeenCalledTimes(2);
    });
});

import { useMemo, useState } from 'react';
import { createHighlightSelector, sameHighlight } from '../utils/dictionaryHighlights';
import { useEnglishLexicon } from '../utils/englishLexicon';
import { SaveWordData, useUserDictionaryItemsLight } from './useDictionary';

/** Pending words belong only to this page. The shared dictionary holds confirmed cards. */
export function useWordHighlights() {
    const { data } = useUserDictionaryItemsLight();
    const ready = useEnglishLexicon();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- lexical data changes the index
    const select = useMemo(createHighlightSelector, [ready]);
    const [pending, setPending] = useState<SaveWordData[]>([]);
    const index = useMemo(() => {
        // The query can publish the saved card one render before onSettled clears the preview.
        const extra = pending.map(({ highlightedText, translation, definition }) => ({
            highlightedText, translatedText: translation ?? '', definition: definition ?? '',
        })).filter(word => !data?.some(item => sameHighlight(item, word)));
        return select(extra.length ? [...(data ?? []), ...extra] : data ?? []);
    }, [data, pending, select]);

    return {
        index,
        onMutate: (word: SaveWordData) => {
            setPending(current => [...current, word]);
            return {};
        },
        onSettled: (_data: unknown, _error: unknown, word: SaveWordData) => {
            setPending(current => current.filter(item => item !== word));
        },
    };
}

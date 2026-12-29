import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DictionaryService } from '../../services/DictionaryService';
import { debugError } from '../../utils/debug';
import { CityWord, toCityWords, WordLevel } from '../DictionaryPage/city/plan';
import type { DictionaryItem as EditedWord } from '../DictionaryPage/utils/dictionaryUtils';
import { shuffled } from './wall.logic';

export interface DictionaryItem {
    id: number;
    resourceName: string;
    highlightedText: string;
    translatedText: string;
    context: string;
    note: string | null;
    definition: string;
    imageUrl: string;
    transcription: string;
    timestampSec?: number | null;
    sourceUrl?: string;
}

export const cleanTranscription = (t: string | null | undefined): string =>
    t ? t.replace(/^[/\[\s]+|[/\]\s]+$/g, '').trim() : '';

/** The largest page the API gives. */
const PAGE = 100;

interface Loaded { items: DictionaryItem[]; cursor: number | null; hasMore: boolean; total: number }
const NOTHING: Loaded = { items: [], cursor: null, hasMore: false, total: 0 };

export const useDictionaryItemsSession = (resourceName: string | undefined) => {
    const [loaded, setLoaded] = useState<Loaded>(NOTHING);
    const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
    const [moreFailed, setMoreFailed] = useState(false);
    const [error, setError] = useState<'shuffle' | 'export' | 'delete' | null>(null);
    /** Ids in the shuffled order; null: the order of saving. */
    const [order, setOrder] = useState<number[] | null>(null);
    const [isShuffling, setIsShuffling] = useState(false);
    const [isExporting, setIsExporting] = useState(false);
    const [levels, setLevels] = useState<ReadonlyMap<number, WordLevel>>(new Map());
    const latest = useRef(loaded);
    latest.current = loaded;
    /** Answers of a collection that is no longer open are dropped. */
    const visit = useRef(0);
    const pending = useRef<Promise<boolean> | null>(null);

    const load = useCallback(async () => {
        visit.current += 1;
        const current = visit.current;
        pending.current = null;
        setError(null);
        setMoreFailed(false);
        setOrder(null);
        setLoaded(NOTHING);
        setStatus('loading');
        if (!resourceName) {
            setStatus('error');
            return;
        }
        try {
            const page = await DictionaryService.fetchDictionaryItemsPaginated(resourceName, 0, PAGE);
            if (visit.current !== current) return;
            setLoaded({ items: page.items, cursor: page.nextCursor, hasMore: page.hasMore && page.nextCursor !== null, total: page.totalCount });
            setStatus('ready');
        } catch (err) {
            debugError('Failed to load the collection', err);
            if (visit.current === current) setStatus('error');
        }
    }, [resourceName]);

    useEffect(() => {
        load();
        return () => { visit.current += 1; };
    }, [load]);

    /** One page at a time, whoever asks. Resolves to false when it could not be loaded. */
    const loadMore = useCallback((): Promise<boolean> => {
        if (pending.current) return pending.current;
        const { cursor, hasMore } = latest.current;
        if (!resourceName || !hasMore || cursor === null) return Promise.resolve(true);
        const current = visit.current;
        setMoreFailed(false);
        const request = DictionaryService.fetchDictionaryItemsPaginated(resourceName, cursor, PAGE).then(page => {
            if (visit.current !== current) return false;
            if (page.hasMore && (page.nextCursor === null || page.nextCursor <= cursor)) {
                setMoreFailed(true);
                return false;
            }
            const old = latest.current;
            const known = new Set(old.items.map(({ id }) => id));
            latest.current = {
                ...old,
                items: old.items.concat(page.items.filter(({ id }: DictionaryItem) => !known.has(id))),
                cursor: page.nextCursor,
                hasMore: page.hasMore && page.nextCursor !== null,
            };
            setLoaded(latest.current);
            return true;
        }, err => {
            debugError('Failed to load more words', err);
            if (visit.current === current) setMoreFailed(true);
            return false;
        }).finally(() => { if (pending.current === request) pending.current = null; });
        pending.current = request;
        return request;
    }, [resourceName]);

    const toggleShuffle = useCallback(async () => {
        if (order) {
            setOrder(null);
            return;
        }
        const current = visit.current;
        setError(null);
        setIsShuffling(true);
        let complete = true;
        while (complete && latest.current.hasMore && visit.current === current) complete = await loadMore();
        setIsShuffling(false);
        if (visit.current !== current) return;
        if (complete) setOrder(shuffled(latest.current.items.map(({ id }) => id)));
        else setError('shuffle');
    }, [order, loadMore]);

    /** The same source and rule as on /dictionary, so a word never has two levels. The wall works without them. */
    useEffect(() => {
        let active = true;
        DictionaryService.fetchDictionaryItemsLight()
            .then(items => {
                if (active) setLevels(new Map(toCityWords(items).map(({ id, level }: CityWord) => [id, level])));
            })
            .catch(err => debugError('Failed to load the levels of the words', err));
        return () => { active = false; };
    }, [resourceName]);

    const exportAnki = useCallback(async () => {
        if (!resourceName) return;
        setError(null);
        setIsExporting(true);
        try {
            const blob = await DictionaryService.exportDictionaryByResourceAsAnki(resourceName);
            const url = window.URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.setAttribute('download', `${resourceName}_dictionary.apkg`);
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            window.URL.revokeObjectURL(url);
        } catch (err) {
            debugError('Failed to export the collection', err);
            setError('export');
        } finally {
            setIsExporting(false);
        }
    }, [resourceName]);

    /** Resolves to false when the word is still there. */
    const deleteItem = useCallback(async ({ resourceName: source, id }: DictionaryItem): Promise<boolean> => {
        setError(null);
        try {
            await DictionaryService.deleteDictionaryItem(source, id);
            const old = latest.current;
            latest.current = { ...old, items: old.items.filter(item => item.id !== id), total: Math.max(0, old.total - 1) };
            setLoaded(latest.current);
            return true;
        } catch (err) {
            debugError('Failed to delete the word', err);
            setError('delete');
            return false;
        }
    }, []);

    const saveItem = useCallback(async (draft: EditedWord) => {
        const fields = {
            translatedText: draft.translatedText ?? '', definition: draft.definition ?? '',
            context: draft.context ?? '', note: draft.note ?? '',
        };
        await DictionaryService.updateDictionaryItem(draft.id, fields);
        const old = latest.current;
        latest.current = { ...old, items: old.items.map(item => item.id === draft.id ? { ...item, ...fields } : item) };
        setLoaded(latest.current);
    }, []);

    const items = useMemo(() => {
        if (!order) return loaded.items;
        const byId = new Map(loaded.items.map(item => [item.id, item]));
        return order.map(id => byId.get(id)).filter((item): item is DictionaryItem => Boolean(item));
    }, [loaded.items, order]);

    return {
        items,
        /** Rows of the wall, with the ones that are still to be loaded. */
        total: loaded.hasMore ? Math.max(loaded.total, items.length + 1) : items.length,
        hasMore: loaded.hasMore,
        status, error, levels, moreFailed,
        isShuffled: order !== null,
        isShuffling, isExporting,
        reload: load, loadMore, toggleShuffle, exportAnki, deleteItem, saveItem,
    };
};

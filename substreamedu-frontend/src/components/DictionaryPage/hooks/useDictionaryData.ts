import { useState, useRef, useEffect, useCallback } from 'react';
import { useIntl } from 'react-intl';
import { DictionaryService } from '../../../services/DictionaryService';
import { AuthService } from '../../../services/AuthService';
import { debugError } from '../../../utils/debug';
import { translateKnown } from '../../../locales/knownMessages';
import { DictionaryItem, DictionaryResource } from '../utils/dictionaryUtils';
import { CityWord, toCityWords } from '../city/plan';

export interface UseDictionaryDataOptions {
    viewMode: 'groups' | 'categories' | 'words';
}

export interface UseDictionaryDataReturn {
    resources: DictionaryResource[];
    allWords: DictionaryItem[];
    categories: { categoryName: string; numberOfWords: number }[];
    categoryWords: DictionaryItem[];
    selectedCategoryName: string | null;
    /** Every saved word with its progress; null while loading. */
    cityWords: readonly CityWord[] | null;
    cityFailed: boolean;
    reloadCity: () => Promise<void>;
    status: 'idle' | 'loading' | 'error' | 'success';
    isLoadingWords: boolean;
    isLoadingCategoryWords: boolean;
    categoryFailed: boolean;
    isMember: boolean;
    deleting: string | number | null;
    deleteFailed: boolean;
    exportState: 'idle' | 'loading' | 'success' | 'error';
    isCategorizing: boolean;
    categorizeProgress: { processed: number; total: number; remaining: number } | null;
    categorizeMessage: string | null;
    editingWord: DictionaryItem | null;
    handleDelete: (groupName: string) => Promise<void>;
    handleDeleteWord: (resourceName: string, itemId: number) => Promise<void>;
    handleSaveWord: (updatedWord: DictionaryItem) => Promise<void>;
    handleSelectCategory: (catName: string | null) => Promise<void>;
    handleRunCategorize: () => Promise<void>;
    handleQuickEdit: (word: DictionaryItem) => void;
    handleCancelEdit: () => void;
    handleExport: () => Promise<void>;
    reloadDictionary: () => Promise<void>;
}

export const useDictionaryData = ({ viewMode }: UseDictionaryDataOptions): UseDictionaryDataReturn => {
    const intl = useIntl();
    const [resources, setResources] = useState<DictionaryResource[]>([]);
    const [allWords, setAllWords] = useState<DictionaryItem[]>([]);
    const [categories, setCategories] = useState<{ categoryName: string; numberOfWords: number }[]>([]);
    const [selectedCategoryName, setSelectedCategoryName] = useState<string | null>(null);
    const [categoryWords, setCategoryWords] = useState<DictionaryItem[]>([]);
    const [cityWords, setCityWords] = useState<readonly CityWord[] | null>(null);
    const [cityFailed, setCityFailed] = useState(false);
    const [status, setStatus] = useState<'idle' | 'loading' | 'error' | 'success'>('idle');
    const [isLoadingWords, setIsLoadingWords] = useState(false);
    const [categoryFailed, setCategoryFailed] = useState(false);
    const [isLoadingCategoryWords, setIsLoadingCategoryWords] = useState(false);
    const isMember = Boolean(AuthService.getUserEmail());
    const [exportState, setExportState] = useState<UseDictionaryDataReturn['exportState']>('idle');
    const [deleting, setDeleting] = useState<string | number | null>(null);
    const [deleteFailed, setDeleteFailed] = useState(false);
    const listRequest = useRef(0);
    const cityRequest = useRef(0);
    useEffect(() => {
        if (exportState !== 'success') return;
        const timer = window.setTimeout(() => setExportState('idle'), 1800);
        return () => window.clearTimeout(timer);
    }, [exportState]);
    const [editingWord, setEditingWord] = useState<DictionaryItem | null>(null);

    const [isCategorizing, setIsCategorizing] = useState(false);
    const [categorizeProgress, setCategorizeProgress] = useState<{ processed: number; total: number; remaining: number } | null>(null);
    const [categorizeMessage, setCategorizeMessage] = useState<string | null>(null);

    const reloadCity = useCallback(async () => {
        const request = ++cityRequest.current;
        if (!isMember) {
            setCityWords([]);
            return;
        }
        setCityFailed(false);
        try {
            const items = await DictionaryService.fetchDictionaryItemsLight();
            if (request === cityRequest.current) setCityWords(toCityWords(items));
        } catch (error) {
            if (request !== cityRequest.current) return;
            debugError('Failed to fetch the words of the city', error);
            setCityFailed(true);
        }
    }, [isMember]);

    useEffect(() => { reloadCity(); }, [reloadCity]);

    const fetchData = useCallback(async () => {
        const request = ++listRequest.current;
        setDeleteFailed(false);
        if (!isMember) {
            setResources([]);
            setCategories([]);
            setAllWords([]);
            setStatus('success');
            setIsLoadingWords(false);
            return;
        }
        setStatus('loading');
        try {
            if (viewMode === 'words') setIsLoadingWords(true);
            const items = await (viewMode === 'groups' ? DictionaryService.fetchDictionaryResources()
                : viewMode === 'categories' ? DictionaryService.fetchDictionaryCategories()
                    : DictionaryService.fetchDictionaryItemsByUser());
            if (request !== listRequest.current) return;
            const rows = Array.isArray(items) ? items : [];
            if (viewMode === 'groups') setResources(rows);
            else if (viewMode === 'categories') setCategories(rows);
            else setAllWords(rows);
            setStatus('success');
        } catch (error) {
            if (request !== listRequest.current) return;
            debugError('Failed to fetch data', error);
            setStatus('error');
        } finally {
            if (request === listRequest.current) setIsLoadingWords(false);
        }
    }, [viewMode, isMember]);

    useEffect(() => {
        fetchData();
    }, [fetchData]);

    const handleDelete = useCallback(async (groupName: string) => {
        if (deleting !== null || !window.confirm(intl.formatMessage({ id: 'dictionary.confirmDeleteCollection', defaultMessage: 'Delete “{name}” and all its words? This cannot be undone.' }, { name: translateKnown(intl, groupName) }))) return;
        setDeleting(groupName);
        setDeleteFailed(false);
        try {
            await DictionaryService.deleteDictionaryResource(groupName);
            setResources(prev => prev.filter(r => (r.groupName || '') !== groupName));
            await reloadCity();
        } catch (error) {
            setDeleteFailed(true);
            debugError('Failed to delete resource', error);
        } finally {
            setDeleting(null);
        }
    }, [deleting, reloadCity, intl]);

    const handleDeleteWord = useCallback(async (resourceName: string, itemId: number) => {
        if (deleting !== null || !window.confirm(intl.formatMessage({ id: 'dictionary.confirmDeleteWord', defaultMessage: 'Delete this word and its learning progress?' }))) return;
        setDeleting(itemId);
        setDeleteFailed(false);
        try {
            await DictionaryService.deleteDictionaryItem(resourceName, itemId);
            setAllWords(prev => prev.filter(word => word.id !== itemId));
            setCategoryWords(prev => prev.filter(word => word.id !== itemId));
            setCityWords(prev => prev && prev.filter(word => word.id !== itemId));
        } catch (error) {
            setDeleteFailed(true);
            debugError('Failed to delete word', error);
        } finally {
            setDeleting(null);
        }
    }, [deleting, intl]);

    const handleSaveWord = useCallback(async (updatedWord: DictionaryItem) => {
        try {
            if (typeof DictionaryService.updateDictionaryItem === 'function' && updatedWord.id) {
                await DictionaryService.updateDictionaryItem(updatedWord.id, {
                    translatedText: updatedWord.translatedText || '',
                    definition: updatedWord.definition || '',
                    context: updatedWord.context || '',
                    note: updatedWord.note || '',
                });
            }
            setAllWords(prev => prev.map(word =>
                word.id === updatedWord.id ? updatedWord : word
            ));
            setCategoryWords(prev => prev.map(word =>
                word.id === updatedWord.id ? updatedWord : word
            ));
            setCityWords(prev => prev && prev.map(word => (word.id === updatedWord.id
                ? { ...word, meaning: updatedWord.translatedText?.trim() || updatedWord.definition?.trim() || '' } : word)));
            setEditingWord(null);
        } catch (error) {
            debugError('Failed to update word', error);
            throw error;
        }
    }, []);

    const categoryRequest = useRef(0);
    const handleSelectCategory = useCallback(async (catName: string | null) => {
        const request = ++categoryRequest.current;
        setCategoryFailed(false);
        setSelectedCategoryName(catName);
        setIsLoadingCategoryWords(Boolean(catName));
        if (!catName) {
            setCategoryWords([]);
            return;
        }
        setCategoryWords([]);
        try {
            const items: DictionaryItem[] = [];
            let cursor = 0;
            while (request === categoryRequest.current) {
                const page = await DictionaryService.fetchDictionaryItemsByCategory(catName, cursor, 200);
                if (request !== categoryRequest.current) return;
                items.push(...page.items);
                if (!page.hasMore) break;
                const next = page.items[page.items.length - 1]?.id;
                if (!(next > cursor)) throw Error('Invalid category cursor');
                cursor = next;
            }
            const rawItems = items as Array<Partial<DictionaryItem> & { source?: string; word?: string; translation?: string; repetitionLevel?: number; nextRepetitionDate?: string; status?: string }>;
            const normalizedItems: DictionaryItem[] = rawItems.map((item) => ({
                id: item.id ?? 0,
                resourceName: item.resourceName || item.source || 'vault',
                highlightedText: item.highlightedText || item.word || '',
                translatedText: item.translatedText || item.translation || null,
                context: item.context || null,
                note: item.note || null,
                definition: item.definition || null,
                imageUrl: item.imageUrl || null,
                transcription: item.transcription || null,
                tags: item.tags || [],
                difficulty: item.difficulty,
                lastReviewed: item.lastReviewed,
                status: item.status,
                reviewCount: item.totalReviews ?? (item.reviewCount || item.repetitionLevel || 0),
                nextReview: item.nextReview || item.nextRepetitionDate,
                mastered: item.mastered || item.status === 'mastered',
            }));
            setCategoryWords(normalizedItems);
        } catch (err) {
            if (request !== categoryRequest.current) return;
            setCategoryFailed(true);
            debugError('Failed to fetch category items', err);
            setCategoryWords([]);
        } finally {
            if (request === categoryRequest.current) setIsLoadingCategoryWords(false);
        }
    }, []);

    const handleRunCategorize = useCallback(async () => {
        if (isCategorizing) return;
        setIsCategorizing(true);
        setCategorizeMessage(intl.formatMessage({ id: 'dictionary.categorizeRunning', defaultMessage: 'Categorizing vocabulary into semantic themes...' }));
        try {
            let remaining = 1;
            let totalProcessed = 0;
            while (remaining > 0) {
                const res = await DictionaryService.categorizeUserVocabulary(100);
                totalProcessed += res.categorized;
                remaining = res.remaining;
                setCategorizeProgress({
                    processed: totalProcessed,
                    total: res.total,
                    remaining: res.remaining,
                });
                if (res.categorized === 0 && res.remaining === 0) {
                    break;
                }
                if (res.remaining > 0) {
                    await new Promise(r => setTimeout(r, 200));
                }
            }
            setCategorizeMessage(intl.formatMessage({ id: 'dictionary.categorizeSuccess', defaultMessage: '{count, plural, one {Successfully categorized # word!} other {Successfully categorized # words!}}' }, { count: totalProcessed }));
            const updatedCats = await DictionaryService.fetchDictionaryCategories();
            setCategories(Array.isArray(updatedCats) ? updatedCats : []);
        } catch (err) {
            debugError('Failed to categorize dictionary', err);
            setCategorizeMessage(intl.formatMessage({ id: 'dictionary.categorizeFailed', defaultMessage: 'Categorization failed. Please try again.' }));
        } finally {
            setIsCategorizing(false);
        }
    }, [isCategorizing, intl]);

    const handleQuickEdit = useCallback((word: DictionaryItem) => {
        setEditingWord(word);
    }, []);

    const handleCancelEdit = useCallback(() => {
        setEditingWord(null);
    }, []);

    const handleExport = useCallback(async () => {
        let url: string | null = null;
        if (exportState === 'loading') return;
        setExportState('loading');
        try {
            const blob = await DictionaryService.exportAllDictionaryAsAnki();
            url = URL.createObjectURL(blob);
            const link = document.createElement("a");
            link.href = url;
            link.setAttribute("download", "full_dictionary.apkg");
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            setExportState('success');
        } catch (error) {
            setExportState('error');
            debugError('Export failed', error);
        } finally {
            if (url) {
                setTimeout(() => URL.revokeObjectURL(url!), 100);
            }
        }
    }, [exportState]);

    const reloadDictionary = useCallback(async () => {
        await Promise.all([fetchData(), reloadCity()]);
    }, [fetchData, reloadCity]);

    return {
        resources,
        allWords,
        categories,
        categoryWords,
        selectedCategoryName,
        cityWords,
        cityFailed,
        reloadCity,
        status,
        isLoadingWords,
        isLoadingCategoryWords,
        categoryFailed,
        isMember,
        exportState,
        deleting,
        deleteFailed,
        isCategorizing,
        categorizeProgress,
        categorizeMessage,
        editingWord,
        handleDelete,
        handleDeleteWord,
        handleSaveWord,
        handleSelectCategory,
        handleRunCategorize,
        handleQuickEdit,
        handleCancelEdit,
        handleExport,
        reloadDictionary,
    };
};

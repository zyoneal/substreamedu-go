import { useState, useEffect, useMemo, useCallback } from 'react';
import { IntlShape } from 'react-intl';
import { translateKnown, translateSource } from '../../../locales/knownMessages';
import { levelOf, WordLevel } from '../city/plan';
import {
    DictionaryItem,
    DictionaryResource,
    getSourceType,
    ITEMS_PER_PAGE,
    SEARCH_DEBOUNCE_MS,
} from '../utils/dictionaryUtils';

function matchesWord(word: DictionaryItem, query: string) {
    return !query || [word.highlightedText, word.translatedText, word.definition, word.context, word.note]
        .some(value => value?.toLowerCase().includes(query));
}

export interface UseDictionarySearchPaginationOptions {
    resources: DictionaryResource[];
    allWords: DictionaryItem[];
    categories: { categoryName: string; numberOfWords: number }[];
    categoryWords: DictionaryItem[];
    levels: ReadonlyMap<number, WordLevel>;
    intl: IntlShape;
}

export interface UseDictionarySearchPaginationReturn {
    search: { query: string; debouncedQuery: string };
    setSearchQuery: (query: string, immediate?: boolean) => void;
    clearSearch: () => void;
    view: {
        mode: 'groups' | 'categories' | 'words';
        layout: 'grid' | 'list';
        currentPage: number;
    };
    setViewMode: (mode: 'groups' | 'categories' | 'words') => void;
    setLayout: (layout: 'grid' | 'list') => void;
    handlePageChange: (newPage: number) => void;
    selectedCategory: string | null;
    setSelectedCategory: (cat: string | null) => void;
    selectedLevel: WordLevel | null;
    setSelectedLevel: (level: WordLevel | null) => void;
    displayedResources: DictionaryResource[];
    sortedFilteredWords: DictionaryItem[];
    duplicateWordKeys: Set<string>;
    displayedWords: DictionaryItem[];
    totalPages: number;
    filteredCategoryList: { categoryName: string; numberOfWords: number }[];
    filteredCategoryWords: DictionaryItem[];
}

export const useDictionarySearchPagination = ({
    resources,
    allWords,
    categories,
    categoryWords,
    levels,
    intl,
}: UseDictionarySearchPaginationOptions): UseDictionarySearchPaginationReturn => {
    const [search, setSearch] = useState<{ query: string; debouncedQuery: string }>({
        query: '',
        debouncedQuery: '',
    });

    const [view, setView] = useState<{
        mode: 'groups' | 'categories' | 'words';
        layout: 'grid' | 'list';
        currentPage: number;
    }>({
        mode: 'groups',
        layout: 'grid',
        currentPage: 1,
    });

    const [selectedCategory, changeCategory] = useState<string | null>(null);
    const [selectedLevel, changeLevel] = useState<WordLevel | null>(null);
    const resetPage = useCallback(() => setView(prev => ({ ...prev, currentPage: 1 })), []);
    const setSelectedCategory = useCallback((category: string | null) => {
        changeCategory(category);
        resetPage();
    }, [resetPage]);
    const setSelectedLevel = useCallback((level: WordLevel | null) => {
        changeLevel(level);
        resetPage();
    }, [resetPage]);

    useEffect(() => {
        const query = search.query.trim();
        if (query === search.debouncedQuery) return;
        const timer = window.setTimeout(() => {
            setSearch(prev => ({ ...prev, debouncedQuery: query }));
            resetPage();
        }, SEARCH_DEBOUNCE_MS);
        return () => window.clearTimeout(timer);
    }, [search.query, search.debouncedQuery, resetPage]);

    const setSearchQuery = useCallback((query: string, immediate = false) => {
        if (!immediate && query.trim()) {
            setSearch(prev => ({ ...prev, query }));
            return;
        }
        setSearch({ query, debouncedQuery: query.trim() });
        resetPage();
    }, [resetPage]);

    const clearSearch = useCallback(() => setSearchQuery(''), [setSearchQuery]);

    const setViewMode = useCallback((mode: 'groups' | 'categories' | 'words') => {
        setView(prev => ({ ...prev, mode, currentPage: 1 }));
    }, []);

    const setLayout = useCallback((layout: 'grid' | 'list') => {
        setView(prev => ({ ...prev, layout }));
    }, []);

    const handlePageChange = useCallback((newPage: number) => {
        setView(prev => ({ ...prev, currentPage: newPage }));
    }, []);

    const query = search.debouncedQuery.toLowerCase();
    const displayedResources = useMemo(() => resources.filter(({ groupName }) => {
        const name = groupName || '';
        if (selectedCategory && getSourceType(name) !== selectedCategory) return false;
        return !query || name.toLowerCase().includes(query) || translateSource(intl, name).toLowerCase().includes(query);
    }), [resources, selectedCategory, query, intl]);

    const filteredWordsByCategory = useMemo(() => allWords.filter(word => {
        if (selectedCategory && (!word.resourceName || getSourceType(word.resourceName) !== selectedCategory)) return false;
        if (selectedLevel && (levels.get(word.id) ?? levelOf(word)) !== selectedLevel) return false;
        return matchesWord(word, query);
    }), [allWords, selectedCategory, selectedLevel, levels, query]);

    const { sortedFilteredWords, duplicateWordKeys } = useMemo(() => {
        const groups = new Map<string, DictionaryItem[]>();
        for (const item of filteredWordsByCategory) {
            const key = (item.highlightedText || '').trim().toLowerCase();
            const list = groups.get(key) || [];
            list.push(item);
            groups.set(key, list);
        }

        const dupKeys = new Set<string>();
        const groupEntries = Array.from(groups.entries());
        for (const [key, items] of groupEntries) {
            if (key && items.length > 1) {
                dupKeys.add(key);
            }
        }

        groupEntries.sort((a, b) => {
            const countDiff = b[1].length - a[1].length;
            if (countDiff !== 0) return countDiff;
            return a[0].localeCompare(b[0]);
        });

        const result: DictionaryItem[] = [];
        for (const [, items] of groupEntries) {
            items.sort((a, b) => a.id - b.id);
            result.push(...items);
        }
        return { sortedFilteredWords: result, duplicateWordKeys: dupKeys };
    }, [filteredWordsByCategory]);

    const totalPages = Math.ceil(sortedFilteredWords.length / ITEMS_PER_PAGE);
    // Removing the last result on a page should leave a visible page of words.
    const currentPage = Math.min(view.currentPage, totalPages || 1);
    const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
    const displayedWords = sortedFilteredWords.slice(startIndex, startIndex + ITEMS_PER_PAGE);

    const filteredCategoryList = useMemo(() => categories.filter(c =>
        !query || translateKnown(intl, c.categoryName).toLowerCase().includes(query)
    ), [categories, intl, query]);

    const filteredCategoryWords = useMemo(() => categoryWords.filter(word => matchesWord(word, query)),
        [categoryWords, query]);

    return {
        search,
        setSearchQuery,
        clearSearch,
        view: { ...view, currentPage },
        setViewMode,
        setLayout,
        handlePageChange,
        selectedCategory,
        setSelectedCategory,
        selectedLevel,
        setSelectedLevel,
        displayedResources,
        sortedFilteredWords,
        duplicateWordKeys,
        displayedWords,
        totalPages,
        filteredCategoryList,
        filteredCategoryWords,
    };
};

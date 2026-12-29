import React from 'react';
import { Link } from 'react-router-dom';
import { useIntl } from 'react-intl';
import { ArrowLeft, ArrowRight, Download, Grid3X3, List, Search, Upload, X } from 'lucide-react';

import { Skeleton } from '../ui/Skeleton';
import { SegmentedControl } from '../ui/SegmentedControl';
import { LoadingToSuccessButton } from '../ui/LoadingToSuccessButton';
import { usePixzenTheme } from '../HomePage/pixzen/usePixzenTheme';
import { prefersReducedMotion } from '../PhraseStage/usePhraseStage';
import { translateKnown } from '../../locales/knownMessages';
import { useDictionaryData } from './hooks/useDictionaryData';
import { useDictionarySearchPagination } from './hooks/useDictionarySearchPagination';
import { DictionaryItem } from './utils/dictionaryUtils';
import type { WordLevel } from './city/plan';
import { CityScene } from './components/CityScene';
import { DictionaryResourceCard } from './components/DictionaryResourceCard';
import { DictionaryWordCard } from './components/DictionaryWordCard';
import { DictionaryPagination } from './components/DictionaryPagination';
import { DictionaryEditModal } from './components/DictionaryEditModal';
import { DictionaryImportModal } from './components/DictionaryImportModal';
import { EmptyNote } from './components/EmptyNote';
import { ThemesView } from './components/ThemesView';
import styles from './DictionaryPage.module.css';

type ViewMode = 'groups' | 'categories' | 'words';

const DictionaryPage: React.FC = () => {
    usePixzenTheme();
    const intl = useIntl();
    const library = React.useRef<HTMLElement>(null);
    const [isImportModalOpen, setIsImportModalOpen] = React.useState(false);
    const librarySearch = React.useRef<HTMLInputElement>(null);

    const [viewMode, setViewModeState] = React.useState<ViewMode>('groups');
    const data = useDictionaryData({ viewMode });
    const { status, cityWords, selectedCategoryName, handleSelectCategory, exportState } = data;
    // The list and the city have to agree on how well a word is known.
    const levels = React.useMemo(() => new Map((cityWords || []).map(({ id, level }) => [id, level])), [cityWords]);
    const {
        search,
        setSearchQuery,
        clearSearch,
        view,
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
    } = useDictionarySearchPagination({
        levels,
        resources: data.resources,
        allWords: data.allWords,
        categories: data.categories,
        categoryWords: data.categoryWords,
        intl,
    });
    const query = search.debouncedQuery;
    const resultCount = view.mode === 'words' ? sortedFilteredWords.length
        : view.mode === 'groups' ? displayedResources.length : filteredCategoryList.length;

    const [themeLimit, setThemeLimit] = React.useState(100);
    React.useEffect(() => setThemeLimit(100), [selectedCategoryName, query]);

    const toLibrary = () => {
        library.current?.focus({ preventScroll: true });
        library.current?.scrollIntoView?.({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });
    };
    const resetFilters = () => {
        clearSearch();
        setSelectedCategory(null);
        setSelectedLevel(null);
    };
    const filtered = Boolean(query || selectedCategory || selectedLevel);

    const handleSwitchViewMode = (mode: ViewMode) => {
        setViewModeState(mode);
        setViewMode(mode);
        resetFilters();
        handleSelectCategory(null);
    };

    const showInList = (text: string, level: WordLevel | null = null) => {
        handleSwitchViewMode('words');
        setSearchQuery(text, true);
        setSelectedLevel(level);
        toLibrary();
    };

    const openTheme = (name: string | null) => {
        clearSearch();
        void handleSelectCategory(name);
        toLibrary();
    };

    const handleYouGlishClick = (text: string) => {
        const encodedText = encodeURIComponent(text);
        window.open(`https://youglish.com/pronounce/${encodedText}/english`, '_blank');
    };

    const viewModeOptions = [
        { value: 'groups' as const, label: intl.formatMessage({ id: 'groups', defaultMessage: 'Collections' }) },
        { value: 'categories' as const, label: intl.formatMessage({ id: 'categories', defaultMessage: 'Themes' }) },
        { value: 'words' as const, label: intl.formatMessage({ id: 'allWords', defaultMessage: 'All Words' }) },
    ];

    const sourceOptions = [
        { value: 'all', label: intl.formatMessage({ id: 'dictionary.categories.all', defaultMessage: 'All' }) },
        { value: 'youtube', label: intl.formatMessage({ id: 'dictionary.categories.youtube', defaultMessage: 'YouTube' }) },
        { value: 'movies', label: intl.formatMessage({ id: 'dictionary.categories.movies', defaultMessage: 'Movies' }) },
        { value: 'text', label: intl.formatMessage({ id: 'dictionary.categories.text', defaultMessage: 'Texts' }) },
        { value: 'songs', label: intl.formatMessage({ id: 'dictionary.categories.songs', defaultMessage: 'Lyrics' }) },
        { value: 'groups', label: intl.formatMessage({ id: 'dictionary.categories.groups', defaultMessage: 'Groups' }) },
    ];

    const wordRow = (word: DictionaryItem, index: number, isDuplicate = false) => (
        <DictionaryWordCard
            key={word.id || `word-${index}`}
            word={word}
            index={index}
            level={levels.get(word.id)}
            isDuplicate={isDuplicate}
            deleting={data.deleting !== null}
            onEdit={data.handleQuickEdit}
            onDelete={data.handleDeleteWord}
            onListen={handleYouGlishClick}
        />
    );
    const loadingRows = (
        <div className={styles.skeletonList}>
            {[...Array(6)].map((_, i) => <Skeleton key={i} variant="line" className={styles.skeletonRow} />)}
        </div>
    );
    const clearButton = (
        <button type="button" onClick={resetFilters} className={styles.lineButton}>
            {intl.formatMessage({ id: 'city.reset', defaultMessage: 'Reset filters' })}
        </button>
    );

    const renderGroups = () => (displayedResources.length > 0 ? (
        <div className={view.layout === 'grid' ? styles.rooms : styles.shelf}>
            {displayedResources.map((resource, i) => (
                <DictionaryResourceCard
                    key={resource.groupName || `res-${i}`}
                    resource={resource}
                    layout={view.layout}
                    deleting={data.deleting !== null}
                    onDelete={data.handleDelete}
                />
            ))}
        </div>
    ) : (
        <EmptyNote
            title={!query && filtered
                ? intl.formatMessage({ id: 'city.noMatches', defaultMessage: 'No matches for these filters' })
                : query ? intl.formatMessage({ id: 'dictionary.noCollectionsFor', defaultMessage: 'No collections found for "{query}"' }, { query })
                : intl.formatMessage({ id: 'noGroupsFound', defaultMessage: 'No collections yet' })}
            text={filtered
                ? intl.formatMessage({ id: 'dictionary.tryOtherTerm', defaultMessage: 'Try searching with a different term.' })
                : intl.formatMessage({ id: 'dictionary.emptyHint', defaultMessage: 'Save new words while watching videos, reading subtitles, or exploring songs.' })}
        >
            {!filtered && cityWords && cityWords.length > 0 && (
                <Link to="/videos" className={styles.boxButton}>
                    {intl.formatMessage({ id: 'dictionary.exploreVideos', defaultMessage: 'Explore Videos' })}<ArrowRight size={22} aria-hidden="true" />
                </Link>
            )}
        </EmptyNote>
    ));

    const renderTheme = (name: string) => (
        <>
            <div className={styles.themeHead}>
                <button type="button" onClick={() => openTheme(null)} className={styles.textButton}>
                    <ArrowLeft size={18} aria-hidden="true" />
                    {intl.formatMessage({ id: 'dictionary.backToThemes', defaultMessage: 'Back to Themes' })}
                </button>
                <h2>{translateKnown(intl, name)}</h2>
                <span>{intl.formatMessage({ id: 'common.wordCount', defaultMessage: '{count, plural, one {# word} other {# words}}' }, { count: filteredCategoryWords.length })}</span>
            </div>
            {data.isLoadingCategoryWords ? loadingRows : data.categoryFailed ? (
                <div role="alert" className={styles.emptyNote}>
                    <p>{intl.formatMessage({ id: 'dictionary.themeFailed', defaultMessage: 'Could not load theme.' })}</p>
                    <button type="button" className={styles.lineButton} onClick={() => handleSelectCategory(name)}>
                        {intl.formatMessage({ id: 'dictionary.retry', defaultMessage: 'Retry' })}
                    </button>
                </div>
            ) : filteredCategoryWords.length > 0 ? (
                <>
                    {filteredCategoryWords.slice(0, themeLimit).map((word, i) => wordRow(word, i))}
                    {themeLimit < filteredCategoryWords.length && (
                        <button type="button" className={`${styles.lineButton} ${styles.more}`} onClick={() => setThemeLimit(n => n + 100)}>
                            {intl.formatMessage({ id: 'dictionary.showMore', defaultMessage: 'Show more ({shown} of {total})' }, { shown: themeLimit, total: filteredCategoryWords.length })}
                        </button>
                    )}
                </>
            ) : (
                <EmptyNote
                    title={query
                        ? intl.formatMessage({ id: 'dictionary.noThemeWordsFor', defaultMessage: 'No words found for "{query}" in {theme}' }, { query, theme: translateKnown(intl, name) })
                        : intl.formatMessage({ id: 'dictionary.noThemeWords', defaultMessage: 'No words in this theme' })}
                    text={intl.formatMessage({ id: 'dictionary.noThemeWordsHint', defaultMessage: 'Words categorized under this theme will appear here.' })}
                />
            )}
        </>
    );

    const renderWords = () => (sortedFilteredWords.length > 0 ? (
        <>
            {displayedWords.map((word, i) => wordRow(word, i, duplicateWordKeys.has((word.highlightedText || '').trim().toLowerCase())))}
            <DictionaryPagination
                currentPage={view.currentPage}
                totalPages={totalPages}
                onPageChange={page => { handlePageChange(page); toLibrary(); }}
            />
        </>
    ) : (
        <EmptyNote
            title={!query && filtered
                ? intl.formatMessage({ id: 'city.noMatches', defaultMessage: 'No matches for these filters' })
                : query ? intl.formatMessage({ id: 'dictionary.noWordsFor', defaultMessage: 'No words found for "{query}"' }, { query })
                : intl.formatMessage({ id: 'noWordsFound', defaultMessage: 'No words saved yet' })}
            text={filtered
                ? intl.formatMessage({ id: 'dictionary.adjustSearchOrFilter', defaultMessage: 'Try adjusting your search terms or category filters.' })
                : intl.formatMessage({ id: 'dictionary.noWordsHint', defaultMessage: 'Start adding words to your vocabulary vault during your review sessions.' })}
        />
    ));

    return (
        <div className={styles.page}>
            <CityScene
                words={cityWords}
                failed={data.cityFailed}
                retry={data.reloadCity}
                onShowInList={showInList}
                actions={data.isMember && <>
                    <button
                        type="button"
                        onClick={() => setIsImportModalOpen(true)}
                        className={styles.actionButton}
                        data-tip={intl.formatMessage({ id: 'dictionary.importHint', defaultMessage: 'Import words from CSV or TXT' })}
                        aria-label={intl.formatMessage({ id: 'dictionary.importHint', defaultMessage: 'Import words from CSV or TXT' })}
                    >
                        <Upload size={18} aria-hidden="true" />
                        <span>{intl.formatMessage({ id: 'dictionary.import', defaultMessage: 'Import' })}</span>
                    </button>
                    {Boolean(cityWords?.length) && <LoadingToSuccessButton
                        state={exportState === 'error' ? 'idle' : exportState}
                        onClick={data.handleExport}
                        idleIcon={<Download size={18} />}
                        idleLabel={intl.formatMessage({ id: 'dictionary.exportAnki', defaultMessage: 'Export Anki' })}
                        loadingLabel={intl.formatMessage({ id: 'dictionary.exporting', defaultMessage: 'Exporting...' })}
                        successLabel={intl.formatMessage({ id: 'dictionary.exported', defaultMessage: 'Exported' })}
                        className={styles.actionButton}
                        title={intl.formatMessage({ id: 'dictionary.exportHint', defaultMessage: 'Export entire dictionary to Anki (.apkg)' })}
                        ariaLabel={intl.formatMessage({ id: 'dictionary.exportHint', defaultMessage: 'Export entire dictionary to Anki (.apkg)' })}
                    />}
                    {exportState === 'error' && <p role="alert">
                        {intl.formatMessage({ id: 'city.exportFailed', defaultMessage: 'Could not export to Anki. Try again.' })}
                    </p>}
                </>}
            />

            <section ref={library} tabIndex={-1} className={styles.library}
                aria-label={intl.formatMessage({ id: 'dictionary.viewMode', defaultMessage: 'View mode' })}>
                <SegmentedControl
                    options={viewModeOptions}
                    value={view.mode}
                    onChange={handleSwitchViewMode}
                    ariaLabel={intl.formatMessage({ id: 'dictionary.viewMode', defaultMessage: 'View mode' })}
                    roleMode="tablist"
                    className={styles.tabs}
                />

                <div className={styles.controlsContainer} data-view={view.mode}>
                    {view.mode !== 'categories' && <>
                        <select className={styles.sourceSelect} value={selectedCategory ?? 'all'}
                            aria-label={intl.formatMessage({ id: 'dictionary.sourceFilter', defaultMessage: 'Source category filter' })}
                            onChange={event => setSelectedCategory(event.target.value === 'all' ? null : event.target.value)}>
                            {sourceOptions.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
                        </select>
                        <SegmentedControl
                            options={sourceOptions}
                            value={selectedCategory ?? 'all'}
                            onChange={(val) => setSelectedCategory(val === 'all' ? null : val)}
                            ariaLabel={intl.formatMessage({ id: 'dictionary.sourceFilter', defaultMessage: 'Source category filter' })}
                            roleMode="tablist"
                            size="sm"
                            className={styles.filter}
                        />
                    </>}
                    {view.mode === 'words' && (
                        <select className={styles.levelSelect} value={selectedLevel ?? ''}
                            aria-label={intl.formatMessage({ id: 'city.level', defaultMessage: 'Learning status' })}
                            onChange={event => setSelectedLevel((event.target.value || null) as WordLevel | null)}>
                            <option value="">{intl.formatMessage({ id: 'city.levelAll', defaultMessage: 'All levels' })}</option>
                            <option value="new">{intl.formatMessage({ id: 'dictionary.levelNew', defaultMessage: 'New' })}</option>
                            <option value="learning">{intl.formatMessage({ id: 'dictionary.levelLearning', defaultMessage: 'Learning' })}</option>
                            <option value="mastered">{intl.formatMessage({ id: 'dictionary.levelMastered', defaultMessage: 'Mastered' })}</option>
                        </select>
                    )}
                    <div className={styles.searchWrapper} role="search">
                        <Search size={20} aria-hidden="true" />
                        <input
                            type="text"
                            placeholder={
                                view.mode === 'groups'
                                    ? intl.formatMessage({ id: 'searchGroupsPlaceholder', defaultMessage: 'Search collections...' })
                                    : view.mode === 'categories' && !selectedCategoryName
                                    ? intl.formatMessage({ id: 'dictionary.searchThemes', defaultMessage: 'Search themes or words...' })
                                    : intl.formatMessage({ id: 'searchWordsPlaceholder', defaultMessage: 'Search words or context...' })
                            }
                            ref={librarySearch}
                            value={search.query}
                            onKeyDown={event => { if (event.key === 'Escape') clearSearch(); }}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            aria-label={intl.formatMessage({ id: 'dictionary.searchLabel', defaultMessage: 'Search dictionary' })}
                        />
                        {search.query && (
                            <button
                                type="button"
                                onClick={() => { clearSearch(); librarySearch.current?.focus(); }}
                                aria-label={intl.formatMessage({ id: 'dictionary.clearSearch', defaultMessage: 'Clear Search' })}
                            >
                                <X size={18} aria-hidden="true" />
                            </button>
                        )}
                    </div>
                    {view.mode === 'groups' && (
                        <div className={styles.layoutToggle} role="radiogroup" aria-label={intl.formatMessage({ id: 'dictionary.layoutMode', defaultMessage: 'Layout mode' })}>
                            {([
                                ['grid', Grid3X3, intl.formatMessage({ id: 'dictionary.layoutGrid', defaultMessage: 'Grid layout' })],
                                ['list', List, intl.formatMessage({ id: 'dictionary.layoutList', defaultMessage: 'List layout' })],
                            ] as const).map(([layout, Icon, label]) => (
                                <button
                                    key={layout}
                                    type="button"
                                    onClick={() => setLayout(layout)}
                                    tabIndex={view.layout === layout ? 0 : -1}
                                    onKeyDown={event => {
                                        if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
                                        event.preventDefault();
                                        const next = layout === 'grid' ? 'list' : 'grid';
                                        setLayout(next);
                                        const button = event.currentTarget;
                                        const sibling = button.nextElementSibling || button.previousElementSibling;
                                        if (sibling instanceof HTMLButtonElement) sibling.focus();
                                    }}
                                    role="radio"
                                    aria-checked={view.layout === layout}
                                    data-tip={label}
                                    aria-label={label}
                                >
                                    <Icon size={20} aria-hidden="true" />
                                </button>
                            ))}
                        </div>
                    )}
                </div>

                {data.deleteFailed && <p role="alert" className={styles.editErrorText}>
                    {intl.formatMessage({ id: 'city.deleteFailed', defaultMessage: 'Could not delete this item. Try again.' })}
                </p>}
                {filtered && !selectedCategoryName && status === 'success' && (
                    <div className={styles.results}>
                        <span aria-live="polite">
                            {intl.formatMessage({ id: 'city.results', defaultMessage: 'Results: {count}' }, { count: resultCount })}
                        </span>
                        {clearButton}
                    </div>
                )}
                <div className={styles.mainContentArea} aria-busy={status === 'loading'}>
                    {status === 'loading' || (view.mode === 'words' && data.isLoadingWords) ? loadingRows
                        : status === 'error' ? (
                            <div role="alert" className={styles.emptyNote}>
                                <p>{intl.formatMessage({ id: 'city.failed', defaultMessage: 'Could not load your words' })}</p>
                                <button type="button" className={styles.lineButton} onClick={data.reloadDictionary}>
                                    {intl.formatMessage({ id: 'dictionary.retry', defaultMessage: 'Retry' })}
                                </button>
                            </div>
                        ) : view.mode === 'groups' ? renderGroups()
                        : view.mode === 'words' ? renderWords()
                        : !data.isMember ? (
                            <EmptyNote
                                title={intl.formatMessage({ id: 'dictionary.noThemes', defaultMessage: 'No themes yet' })}
                                text={intl.formatMessage({ id: 'dictionary.emptyHint', defaultMessage: 'Save a word to get started.' })}
                            />
                        )
                        : selectedCategoryName !== null ? renderTheme(selectedCategoryName)
                        : (
                            <ThemesView
                                themes={filteredCategoryList}
                                query={query}
                                isCategorizing={data.isCategorizing}
                                categorizeProgress={data.categorizeProgress}
                                categorizeMessage={data.categorizeMessage}
                                onCategorize={data.handleRunCategorize}
                                onOpen={openTheme}
                            />
                        )}
                </div>
            </section>

            <DictionaryEditModal
                word={data.editingWord}
                isOpen={Boolean(data.editingWord)}
                onClose={data.handleCancelEdit}
                onSave={data.handleSaveWord}
            />

            <DictionaryImportModal
                isOpen={isImportModalOpen}
                onClose={() => setIsImportModalOpen(false)}
                onImportComplete={data.reloadDictionary}
            />
        </div>
    );
};

export default DictionaryPage;

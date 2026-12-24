import React from 'react';
import { Link } from 'react-router-dom';
import { useIntl } from 'react-intl';
import { motion } from 'framer-motion';

import Download from 'lucide-react/dist/esm/icons/download';
import Search from 'lucide-react/dist/esm/icons/search';
import BookOpen from 'lucide-react/dist/esm/icons/book-open';
import Grid3X3 from 'lucide-react/dist/esm/icons/grid-3x3';
import List from 'lucide-react/dist/esm/icons/list';
import Play from 'lucide-react/dist/esm/icons/play';
import Film from 'lucide-react/dist/esm/icons/film';
import Music from 'lucide-react/dist/esm/icons/music';
import Folder from 'lucide-react/dist/esm/icons/folder';
import Type from 'lucide-react/dist/esm/icons/type';
import Lightbulb from 'lucide-react/dist/esm/icons/sparkles';
import Layers from 'lucide-react/dist/esm/icons/layers';
import X from 'lucide-react/dist/esm/icons/x';
import ArrowLeft from 'lucide-react/dist/esm/icons/arrow-left';
import RefreshCw from 'lucide-react/dist/esm/icons/refresh-cw';
import Tag from 'lucide-react/dist/esm/icons/tag';
import CheckCircle2 from 'lucide-react/dist/esm/icons/check-circle-2';
import { Upload, Users } from 'lucide-react';

import { Skeleton } from '../ui/Skeleton';
import { Input } from '../ui/input';
import { SegmentedControl } from '../ui/SegmentedControl';
import { LoadingToSuccessButton, LoadingButtonState } from '../ui/LoadingToSuccessButton';
import { AnimatedStatValue } from '../ui/AnimatedStatValue';
import { StorageMeter } from '../ui/StorageMeter';
import { usePixzenTheme } from '../HomePage/pixzen/usePixzenTheme';
import { parseDoTags } from '../../utils/textUtils';
import { translateKnown } from '../../locales/knownMessages';
import { useDictionaryData } from './hooks/useDictionaryData';
import { useDictionarySearchPagination } from './hooks/useDictionarySearchPagination';
import { DictionaryResourceCard } from './components/DictionaryResourceCard';
import { DictionaryWordCard } from './components/DictionaryWordCard';
import { DictionaryPagination } from './components/DictionaryPagination';
import { DictionaryEditModal } from './components/DictionaryEditModal';
import { DictionaryImportModal } from './components/DictionaryImportModal';
import styles from './DictionaryPage.module.css';

const DictionaryPage: React.FC = () => {
    usePixzenTheme();
    const intl = useIntl();
    const [isImportModalOpen, setIsImportModalOpen] = React.useState(false);
    const [exportSuccess, setExportSuccess] = React.useState(false);
    const wasExportingRef = React.useRef(false);

    const containerVariants = {
        hidden: { opacity: 0 },
        visible: {
            opacity: 1,
            transition: {
                staggerChildren: 0.05,
                delayChildren: 0.05
            }
        }
    };

    const itemVariants = {
        hidden: { opacity: 0, y: 12 },
        visible: {
            opacity: 1,
            y: 0,
            transition: { duration: 0.4, ease: [0.16, 1, 0.3, 1] }
        }
    };

    // 1. Data & Server Mutations Hook
    const [viewModeState, setViewModeState] = React.useState<'groups' | 'categories' | 'words'>('groups');
    const {
        resources,
        allWords,
        categories,
        categoryWords,
        selectedCategoryName,
        srsStats,
        status,
        isLoadingWords,
        isLoadingCategoryWords,
        categoryFailed,
        isExporting,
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
    } = useDictionaryData({ viewMode: viewModeState });

    // 2. Search, Layout & Pagination Hook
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
        displayedResources,
        sortedFilteredWords,
        duplicateWordKeys,
        displayedWords,
        totalPages,
        filteredCategoryList,
        filteredCategoryWords,
        totalWordsCount,
        masteredCount,
        activeGroupsCount,
    } = useDictionarySearchPagination({
        resources,
        allWords,
        categories,
        categoryWords,
        intl,
    });

    const [themeLimit, setThemeLimit] = React.useState(100);
    React.useEffect(() => setThemeLimit(100), [selectedCategoryName, search.debouncedQuery]);

    const handleSwitchViewMode = (mode: 'groups' | 'categories' | 'words') => {
        setViewModeState(mode);
        setViewMode(mode);
        clearSearch();
        setSelectedCategory(null);
        handleSelectCategory(null);
    };

    const handleYouGlishClick = (text: string) => {
        const encodedText = encodeURIComponent(text);
        window.open(`https://youglish.com/pronounce/${encodedText}/english`, '_blank');
    };

    const filterCategories = [
        {
            key: null,
            label: intl.formatMessage({ id: 'dictionary.categories.all', defaultMessage: 'All' }),
            icon: Layers
        },
        {
            key: 'youtube',
            label: intl.formatMessage({ id: 'dictionary.categories.youtube', defaultMessage: 'YouTube' }),
            icon: Play
        },
        {
            key: 'movies',
            label: intl.formatMessage({ id: 'dictionary.categories.movies', defaultMessage: 'Movies' }),
            icon: Film
        },
        {
            key: 'text',
            label: intl.formatMessage({ id: 'dictionary.categories.text', defaultMessage: 'Texts' }),
            icon: Type
        },
        {
            key: 'songs',
            label: intl.formatMessage({ id: 'dictionary.categories.songs', defaultMessage: 'Lyrics' }),
            icon: Music
        },
        {
            key: 'groups',
            label: intl.formatMessage({ id: 'dictionary.categories.groups', defaultMessage: 'Groups' }),
            icon: Users
        }
    ];

    React.useEffect(() => {
        if (wasExportingRef.current && !isExporting) {
            setExportSuccess(true);
            const timer = window.setTimeout(() => setExportSuccess(false), 1800);
            wasExportingRef.current = false;
            return () => window.clearTimeout(timer);
        }
        wasExportingRef.current = isExporting;
        return undefined;
    }, [isExporting]);

    const exportButtonState: LoadingButtonState = isExporting
        ? 'loading'
        : exportSuccess
        ? 'success'
        : 'idle';

    const viewModeOptions = [
        {
            value: 'groups' as const,
            label: intl.formatMessage({ id: 'groups', defaultMessage: 'Collections' }),
            icon: <Folder size={15} />,
        },
        {
            value: 'categories' as const,
            label: intl.formatMessage({ id: 'categories', defaultMessage: 'Themes' }),
            icon: <Lightbulb size={15} />,
        },
        {
            value: 'words' as const,
            label: intl.formatMessage({ id: 'allWords', defaultMessage: 'All Words' }),
            icon: <BookOpen size={15} />,
        },
    ];

    const categoryFilterOptions = filterCategories.map((cat) => {
        const Icon = cat.icon;
        return {
            value: cat.key ?? 'all',
            label: cat.label,
            icon: <Icon size={14} />,
        };
    });

    const meterBreakdown = React.useMemo(() => {
        if (srsStats && srsStats.totalWords > 0) {
            const total = totalWordsCount > 0 ? totalWordsCount : srsStats.totalWords;
            const mastered = Math.min(masteredCount, srsStats.learningWords);
            const learning = Math.max(0, srsStats.learningWords - mastered);
            const newCount = Math.max(0, srsStats.newWords);
            return { total, mastered, learning, newCount };
        }
        if (allWords.length > 0) {
            const learning = allWords.filter(
                (w) => w && !w.mastered && (w.reviewCount ?? 0) > 0 && (w.reviewCount ?? 0) < 5
            ).length;
            const newCount = Math.max(0, allWords.length - masteredCount - learning);
            return {
                total: totalWordsCount > 0 ? totalWordsCount : allWords.length,
                mastered: masteredCount,
                learning,
                newCount,
            };
        }
        return null;
    }, [srsStats, allWords, totalWordsCount, masteredCount]);

    return (
        <motion.div
            className={styles.dictionaryContainer}
            initial="hidden"
            animate="visible"
            variants={containerVariants}
        >
            <div className="pixzenGrain" aria-hidden="true" />

            <div className={styles.contentWrapper}>
                {/* Apple-Minimalist Top Bar */}
                <motion.div className={styles.topBar} variants={itemVariants}>
                    <h1 className={styles.pageTitle}>
                        {parseDoTags(intl.formatMessage({
                            id: 'dictionaryTitle',
                            defaultMessage: 'My <do>dictionary</do>'
                        }), styles.accent)}
                    </h1>

                    <div className={styles.topBarActions}>
                        {/* Segmented View Mode Toggle */}
                        <SegmentedControl
                            options={viewModeOptions}
                            value={view.mode}
                            onChange={handleSwitchViewMode}
                            ariaLabel={intl.formatMessage({ id: 'dictionary.viewMode', defaultMessage: 'View mode' })}
                            roleMode="tablist"
                            variant="light"
                            size="md"
                        />

                        <button
                            type="button"
                            onClick={() => setIsImportModalOpen(true)}
                            className={styles.exportButton}
                            title={intl.formatMessage({ id: 'dictionary.importHint', defaultMessage: 'Import words from CSV or TXT' })}
                            aria-label={intl.formatMessage({ id: 'dictionary.importHint', defaultMessage: 'Import words from CSV or TXT' })}
                        >
                            <Upload size={14} />
                            <span>{intl.formatMessage({ id: 'dictionary.import', defaultMessage: 'Import' })}</span>
                        </button>

                        <LoadingToSuccessButton
                            state={exportButtonState}
                            onClick={handleExport}
                            idleIcon={<Download size={14} />}
                            idleLabel={intl.formatMessage({ id: 'dictionary.exportAnki', defaultMessage: 'Export Anki' })}
                            loadingLabel={intl.formatMessage({ id: 'dictionary.exporting', defaultMessage: 'Exporting...' })}
                            successLabel={intl.formatMessage({ id: 'dictionary.exported', defaultMessage: 'Exported' })}
                            className={styles.exportButton}
                            title={intl.formatMessage({ id: 'dictionary.exportHint', defaultMessage: 'Export entire dictionary to Anki (.apkg)' })}
                            ariaLabel={intl.formatMessage({ id: 'dictionary.exportHint', defaultMessage: 'Export entire dictionary to Anki (.apkg)' })}
                        />
                    </div>
                </motion.div>

                {/* Top Stats Hero Bar (3 Apple-Minimalist Telemetry Cards) */}
                <motion.div className={styles.statsGrid} variants={itemVariants}>
                    <div className={styles.statCard}>
                        <div className={styles.statHeader}>
                            <span className={styles.statLabel}>{intl.formatMessage({ id: 'dictionary.statTotal', defaultMessage: 'Total Vocabulary Words' })}</span>
                            <BookOpen size={16} className={styles.statIcon} />
                        </div>
                        <div className={styles.statBottomRow}>
                            <AnimatedStatValue value={totalWordsCount} className={styles.statValue} />
                            <span className={styles.statSubtext}>{intl.formatMessage({ id: 'dictionary.statTotalUnit', defaultMessage: '{count, plural, one {word saved} other {words saved}}' }, { count: totalWordsCount })}</span>
                        </div>
                    </div>

                    <div className={styles.statCard}>
                        <div className={styles.statHeader}>
                            <span className={styles.statLabel}>{intl.formatMessage({ id: 'dictionary.statMastered', defaultMessage: 'Mastered in Memory' })}</span>
                            <Lightbulb size={16} className={styles.statIcon} />
                        </div>
                        <div className={styles.statBottomRow}>
                            <AnimatedStatValue value={masteredCount} className={styles.statValue} />
                            <span className={styles.statSubtext}>
                                {intl.formatMessage({ id: 'dictionary.statRetention', defaultMessage: '{percent}% retention' }, { percent: totalWordsCount > 0 ? Math.round((masteredCount / totalWordsCount) * 100) : 0 })}
                            </span>
                        </div>
                    </div>

                    <div className={styles.statCard}>
                        <div className={styles.statHeader}>
                            <span className={styles.statLabel}>{intl.formatMessage({ id: 'dictionary.statCollections', defaultMessage: 'Active Collections' })}</span>
                            <Layers size={16} className={styles.statIcon} />
                        </div>
                        <div className={styles.statBottomRow}>
                            <AnimatedStatValue value={activeGroupsCount} className={styles.statValue} />
                            <span className={styles.statSubtext}>{intl.formatMessage({ id: 'dictionary.statCollectionsUnit', defaultMessage: '{count, plural, one {media source} other {media sources}}' }, { count: activeGroupsCount })}</span>
                        </div>
                    </div>
                </motion.div>

                {meterBreakdown && meterBreakdown.total > 0 && (
                    <motion.div variants={itemVariants} style={{ marginBottom: 16 }}>
                        <StorageMeter
                            total={meterBreakdown.total}
                            ariaLabel={intl.formatMessage({ id: 'dictionary.breakdown', defaultMessage: 'Dictionary retention breakdown' })}
                            segments={[
                                { id: 'mastered', label: intl.formatMessage({ id: 'dictionary.levelMastered', defaultMessage: 'Mastered' }), value: meterBreakdown.mastered, tone: 'mastered' },
                                { id: 'learning', label: intl.formatMessage({ id: 'dictionary.levelLearning', defaultMessage: 'Learning' }), value: meterBreakdown.learning, tone: 'learning' },
                                { id: 'new', label: intl.formatMessage({ id: 'dictionary.meterNew', defaultMessage: 'New' }), value: meterBreakdown.newCount, tone: 'new' },
                            ]}
                        />
                    </motion.div>
                )}

                {/* Single-Row Filter & Search Toolbar */}
                <motion.div className={styles.controlsContainer} variants={itemVariants}>
                    {view.mode !== 'categories' ? (
                        <SegmentedControl
                            options={categoryFilterOptions}
                            value={selectedCategory ?? 'all'}
                            onChange={(val) => setSelectedCategory(val === 'all' ? null : val)}
                            ariaLabel={intl.formatMessage({ id: 'dictionary.sourceFilter', defaultMessage: 'Source category filter' })}
                            roleMode="tablist"
                            variant="light"
                            size="sm"
                        />
                    ) : <div />}

                    <div className={styles.rightActionsGroup}>
                        <div className={styles.searchWrapper} role="search">
                            <Search className={styles.searchIcon} />
                            <Input
                                type="text"
                                placeholder={
                                    view.mode === 'groups'
                                        ? intl.formatMessage({ id: 'searchGroupsPlaceholder', defaultMessage: 'Search collections...' })
                                        : view.mode === 'categories'
                                        ? intl.formatMessage({ id: 'dictionary.searchThemes', defaultMessage: 'Search themes or words...' })
                                        : intl.formatMessage({ id: 'searchWordsPlaceholder', defaultMessage: 'Search words or context...' })
                                }
                                value={search.query}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className={styles.dictionarySearch}
                                aria-label={intl.formatMessage({ id: 'dictionary.searchLabel', defaultMessage: 'Search dictionary' })}
                            />
                            {search.query && (
                                <button
                                    type="button"
                                    onClick={clearSearch}
                                    className={styles.searchClearBtn}
                                    aria-label={intl.formatMessage({ id: 'dictionary.clearSearch', defaultMessage: 'Clear Search' })}
                                >
                                    <X size={14} />
                                </button>
                            )}
                        </div>

                        {view.mode === 'groups' && (
                            <div className={styles.layoutToggle} role="radiogroup" aria-label={intl.formatMessage({ id: 'dictionary.layoutMode', defaultMessage: 'Layout mode' })}>
                                <button
                                    onClick={() => setLayout('grid')}
                                    className={`${styles.layoutButton} ${view.layout === 'grid' ? styles.layoutButtonActive : ''}`}
                                    role="radio"
                                    aria-checked={view.layout === 'grid'}
                                    title={intl.formatMessage({ id: 'dictionary.layoutGrid', defaultMessage: 'Grid layout' })}
                                    aria-label={intl.formatMessage({ id: 'dictionary.layoutGrid', defaultMessage: 'Grid layout' })}
                                >
                                    <Grid3X3 size={15} />
                                </button>
                                <button
                                    onClick={() => setLayout('list')}
                                    className={`${styles.layoutButton} ${view.layout === 'list' ? styles.layoutButtonActive : ''}`}
                                    role="radio"
                                    aria-checked={view.layout === 'list'}
                                    title={intl.formatMessage({ id: 'dictionary.layoutList', defaultMessage: 'List layout' })}
                                    aria-label={intl.formatMessage({ id: 'dictionary.layoutList', defaultMessage: 'List layout' })}
                                >
                                    <List size={15} />
                                </button>
                            </div>
                        )}
                    </div>
                </motion.div>

                {/* Main Content Area */}
                <motion.div className={styles.mainContentArea} variants={itemVariants}>
                    {status === 'loading' || (view.mode === 'words' && isLoadingWords) ? (
                        <div className={styles.skeletonList}>
                            {[...Array(6)].map((_, i) => (
                                <Skeleton key={i} variant="line" className={styles.skeletonRow} />
                            ))}
                        </div>
                    ) : view.mode === 'groups' ? (
                        displayedResources.length > 0 ? (
                            view.layout === 'grid' ? (
                                <div className={styles.groupsGrid}>
                                    {displayedResources.map((res, i) => (
                                        <DictionaryResourceCard
                                            key={res.groupName || `res-${i}`}
                                            resource={res}
                                            index={i}
                                            layout="grid"
                                            onDelete={handleDelete}
                                        />
                                    ))}
                                </div>
                            ) : (
                                <div className={styles.groupsListWrapper}>
                                    {displayedResources.map((res, i) => (
                                        <DictionaryResourceCard
                                            key={res.groupName || `res-${i}`}
                                            resource={res}
                                            index={i}
                                            layout="list"
                                            onDelete={handleDelete}
                                        />
                                    ))}
                                </div>
                            )
                        ) : (
                            <div className={styles.emptyState}>
                                <div className={styles.emptyStateIcon}>
                                    <BookOpen size={26} />
                                </div>
                                <h3 className={styles.emptyStateTitle}>
                                    {search.debouncedQuery
                                        ? intl.formatMessage({ id: 'dictionary.noCollectionsFor', defaultMessage: 'No collections found for "{query}"' }, { query: search.debouncedQuery })
                                        : intl.formatMessage({ id: 'noGroupsFound', defaultMessage: 'No collections yet' })}
                                </h3>
                                <p className={styles.emptyStateText}>
                                    {search.debouncedQuery
                                        ? intl.formatMessage({ id: 'dictionary.tryOtherTerm', defaultMessage: 'Try searching with a different term.' })
                                        : intl.formatMessage({ id: 'dictionary.emptyHint', defaultMessage: 'Save new words while watching videos, reading subtitles, or exploring songs.' })}
                                </p>
                                <div className={styles.emptyStateActions}>
                                    {search.debouncedQuery ? (
                                        <button
                                            onClick={clearSearch}
                                            className={styles.emptyStateActionSecondary}
                                        >
                                            <Search size={14} />
                                            <span>{intl.formatMessage({ id: 'dictionary.clearSearch', defaultMessage: 'Clear Search' })}</span>
                                        </button>
                                    ) : (
                                        <Link to="/videos" className={styles.emptyStateAction}>
                                            <Play size={14} />
                                            <span>{intl.formatMessage({ id: 'dictionary.exploreVideos', defaultMessage: 'Explore Videos' })}</span>
                                        </Link>
                                    )}
                                </div>
                            </div>
                        )
                    ) : view.mode === 'categories' ? (
                        selectedCategoryName !== null ? (
                            <div className={styles.wordsListContainer}>
                                <button
                                    onClick={() => {
                                        handleSelectCategory(null);
                                        clearSearch();
                                    }}
                                    className={styles.backToCategoriesBtn}
                                >
                                    <ArrowLeft size={14} />
                                    <span>{intl.formatMessage({ id: 'dictionary.backToThemes', defaultMessage: 'Back to Themes' })}</span>
                                </button>
                                <div className={styles.categoryHeading}>
                                    <span>{translateKnown(intl, selectedCategoryName)}</span>
                                    <span className={styles.categoryCountBadge}>
                                        {intl.formatMessage({ id: 'common.wordCount', defaultMessage: '{count, plural, one {# word} other {# words}}' }, { count: filteredCategoryWords.length })}
                                    </span>
                                </div>
                                {isLoadingCategoryWords ? (
                                    <div className={styles.skeletonList}>
                                        {[...Array(4)].map((_, i) => (
                                            <Skeleton key={i} variant="line" className={styles.skeletonRow} />
                                        ))}
                                    </div>
                                ) : categoryFailed ? (
                                    <p role="alert">{intl.formatMessage({ id: 'dictionary.themeFailed', defaultMessage: 'Could not load theme.' })} <button type="button"
                                        onClick={() => handleSelectCategory(selectedCategoryName)}>{intl.formatMessage({ id: 'dictionary.retry', defaultMessage: 'Retry' })}</button></p>
                                ) : filteredCategoryWords.length > 0 ? (
                                    <>{filteredCategoryWords.slice(0, themeLimit).map((word, i) => (
                                        <DictionaryWordCard
                                            key={word.id || `cat-word-${i}`}
                                            word={word}
                                            index={i}
                                            onEdit={handleQuickEdit}
                                            onDelete={handleDeleteWord}
                                            onListen={handleYouGlishClick}
                                        />
                                    ))}
                                    {themeLimit < filteredCategoryWords.length && <button type="button"
                                        className={styles.backToCategoriesBtn} onClick={() => setThemeLimit(n => n + 100)}>
                                        {intl.formatMessage({ id: 'dictionary.showMore', defaultMessage: 'Show more ({shown} of {total})' }, { shown: themeLimit, total: filteredCategoryWords.length })}
                                    </button>}</>
                                ) : (
                                    <div className={styles.emptyState}>
                                        <div className={styles.emptyStateIcon}>
                                            <BookOpen size={26} />
                                        </div>
                                        <h3 className={styles.emptyStateTitle}>
                                            {search.debouncedQuery
                                                ? intl.formatMessage({ id: 'dictionary.noThemeWordsFor', defaultMessage: 'No words found for "{query}" in {theme}' }, { query: search.debouncedQuery, theme: translateKnown(intl, selectedCategoryName) })
                                                : intl.formatMessage({ id: 'dictionary.noThemeWords', defaultMessage: 'No words in this theme' })}
                                        </h3>
                                        <p className={styles.emptyStateText}>
                                            {intl.formatMessage({ id: 'dictionary.noThemeWordsHint', defaultMessage: 'Words categorized under this theme will appear here.' })}
                                        </p>
                                    </div>
                                )}
                            </div>
                        ) : (
                            <div className={styles.themesContainer}>
                                {(() => {
                                    const isCategorizeUpToDate =
                                        !isCategorizing &&
                                        categorizeProgress !== null &&
                                        categorizeProgress.remaining === 0;
                                    return (
                                        <div className={styles.categorizeBanner}>
                                            <div className={styles.categorizeBannerText}>
                                                <h3 className={styles.categorizeBannerTitle}>{intl.formatMessage({ id: 'dictionary.categorizeTitle', defaultMessage: 'AI Semantic Categorization' })}</h3>
                                                <p className={styles.categorizeBannerSubtitle}>
                                                    {intl.formatMessage({ id: 'dictionary.categorizeSubtitle', defaultMessage: 'Automatically clusters your phrasal verbs, idioms, and vocabulary into 12 semantic themes.' })}
                                                </p>
                                                {categorizeProgress && (
                                                    <div>
                                                        <div className={styles.categorizeProgressBar}>
                                                            <div
                                                                className={styles.categorizeProgressFill}
                                                                style={{
                                                                    width: `${Math.min(100, Math.round((categorizeProgress.processed / Math.max(1, categorizeProgress.total)) * 100))}%`
                                                                }}
                                                            />
                                                        </div>
                                                        <span className={styles.categorizeStatusText}>
                                                            {isCategorizeUpToDate
                                                                ? categorizeProgress.total > 0
                                                                    ? intl.formatMessage({ id: 'dictionary.categorizeAllDone', defaultMessage: '{total, plural, one {All # word categorized — up to date.} other {All # words categorized — up to date.}}' }, { total: categorizeProgress.total })
                                                                    : intl.formatMessage({ id: 'dictionary.categorizeNothing', defaultMessage: 'Your vocabulary is already up to date.' })
                                                                : intl.formatMessage({ id: 'dictionary.categorizeProgress', defaultMessage: 'Processed {processed} / {total} words ({remaining} remaining)' }, { ...categorizeProgress })}
                                                        </span>
                                                    </div>
                                                )}
                                                {categorizeMessage && !categorizeProgress && (
                                                    <span className={styles.categorizeStatusText}>
                                                        {categorizeMessage}
                                                    </span>
                                                )}
                                            </div>
                                            {isCategorizeUpToDate ? (
                                                <div className={styles.categorizeDoneBadge} role="status">
                                                    <CheckCircle2 size={15} />
                                                    <span>{intl.formatMessage({ id: 'dictionary.upToDate', defaultMessage: 'Up to date' })}</span>
                                                </div>
                                            ) : (
                                                <button
                                                    onClick={handleRunCategorize}
                                                    disabled={isCategorizing}
                                                    className={styles.categorizeBtn}
                                                >
                                                    <RefreshCw size={14} className={isCategorizing ? 'animate-spin' : ''} />
                                                    <span>{isCategorizing ? intl.formatMessage({ id: 'dictionary.categorizing', defaultMessage: 'Categorizing…' }) : intl.formatMessage({ id: 'dictionary.categorize', defaultMessage: 'Categorize Vocabulary' })}</span>
                                                </button>
                                            )}
                                        </div>
                                    );
                                })()}

                                {filteredCategoryList.length > 0 ? (
                                    <div className={styles.groupsGrid}>
                                        {filteredCategoryList.map((cat, i) => (
                                            <div
                                                key={cat.categoryName || `cat-${i}`}
                                                className={`${styles.groupCard} ${styles.themeGroupCard}`}
                                                onClick={() => { clearSearch(); void handleSelectCategory(cat.categoryName); }}
                                                role="button"
                                                tabIndex={0}
                                                onKeyDown={(e) => {
                                                    if (e.key === 'Enter' || e.key === ' ') {
                                                        e.preventDefault();
                                                        clearSearch();
                                                        void handleSelectCategory(cat.categoryName);
                                                    }
                                                }}
                                            >
                                                <div className={styles.groupCardHeader}>
                                                    <div className={styles.groupHeaderLeft}>
                                                        <div className={styles.sourceIconBox}>
                                                            <Tag size={18} />
                                                        </div>
                                                        <h3 className={styles.groupTitle}>
                                                            {translateKnown(intl, cat.categoryName)}
                                                        </h3>
                                                    </div>
                                                    <span className={styles.groupWordCountPill}>
                                                        {intl.formatMessage({ id: 'common.wordCount', defaultMessage: '{count, plural, one {# word} other {# words}}' }, { count: cat.numberOfWords })}
                                                    </span>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                ) : (
                                    <div className={styles.emptyState}>
                                        <div className={styles.emptyStateIcon}>
                                            <Lightbulb size={26} />
                                        </div>
                                        <h3 className={styles.emptyStateTitle}>
                                            {search.debouncedQuery
                                                ? intl.formatMessage({ id: 'dictionary.noThemesFor', defaultMessage: 'No themes found for "{query}"' }, { query: search.debouncedQuery })
                                                : intl.formatMessage({ id: 'dictionary.noThemes', defaultMessage: 'No Themes Categorized Yet' })}
                                        </h3>
                                        <p className={styles.emptyStateText}>
                                            {search.debouncedQuery
                                                ? intl.formatMessage({ id: 'dictionary.adjustSearch', defaultMessage: 'Try adjusting your search terms.' })
                                                : intl.formatMessage({ id: 'dictionary.noThemesHint', defaultMessage: 'Run AI Semantic Categorization above to automatically cluster your words and phrases into 12 themes.' })}
                                        </p>
                                    </div>
                                )}
                            </div>
                        )
                    ) : (
                        sortedFilteredWords.length > 0 ? (
                            <div className={styles.wordsListContainer}>
                                {displayedWords.map((word, i) => (
                                    <DictionaryWordCard
                                        key={word.id || `word-${i}`}
                                        word={word}
                                        index={i}
                                        isDuplicate={duplicateWordKeys.has((word.highlightedText || '').trim().toLowerCase())}
                                        onEdit={handleQuickEdit}
                                        onDelete={handleDeleteWord}
                                        onListen={handleYouGlishClick}
                                    />
                                ))}
                                <DictionaryPagination
                                    currentPage={view.currentPage}
                                    totalPages={totalPages}
                                    onPageChange={handlePageChange}
                                />
                            </div>
                        ) : (
                            <div className={styles.emptyState}>
                                <div className={styles.emptyStateIcon}>
                                    <BookOpen size={26} />
                                </div>
                                <h3 className={styles.emptyStateTitle}>
                                    {search.debouncedQuery
                                        ? intl.formatMessage({ id: 'dictionary.noWordsFor', defaultMessage: 'No words found for "{query}"' }, { query: search.debouncedQuery })
                                        : intl.formatMessage({ id: 'noWordsFound', defaultMessage: 'No words saved yet' })}
                                </h3>
                                <p className={styles.emptyStateText}>
                                    {search.debouncedQuery
                                        ? intl.formatMessage({ id: 'dictionary.adjustSearchOrFilter', defaultMessage: 'Try adjusting your search terms or category filters.' })
                                        : intl.formatMessage({ id: 'dictionary.noWordsHint', defaultMessage: 'Start adding words to your vocabulary vault during your review sessions.' })}
                                </p>
                                <div className={styles.emptyStateActions}>
                                    {search.debouncedQuery && (
                                        <button
                                            onClick={clearSearch}
                                            className={styles.emptyStateActionSecondary}
                                        >
                                            <Search size={14} />
                                            <span>{intl.formatMessage({ id: 'dictionary.clearSearch', defaultMessage: 'Clear Search' })}</span>
                                        </button>
                                    )}
                                </div>
                            </div>
                        )
                    )}
                </motion.div>

                {/* Edit Word Modal */}
                <DictionaryEditModal
                    word={editingWord}
                    isOpen={Boolean(editingWord)}
                    onClose={handleCancelEdit}
                    onSave={handleSaveWord}
                />

                {isImportModalOpen && <DictionaryImportModal
                    isOpen={isImportModalOpen}
                    onClose={() => setIsImportModalOpen(false)}
                    onImportComplete={reloadDictionary}
                />}
            </div>
        </motion.div>
    );
};

export default DictionaryPage;
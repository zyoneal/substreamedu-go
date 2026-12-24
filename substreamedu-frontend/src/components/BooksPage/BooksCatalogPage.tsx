import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useIntl, FormattedMessage } from 'react-intl';
import { Book as BookIcon, Upload, Search } from 'lucide-react';
import { usePixzenTheme } from '../HomePage/pixzen/usePixzenTheme';
import { Book, CEFRLevel, ReadingProgress } from './types/book.types';
import { CURATED_BOOKS } from './data/curatedBooks';
import { BookStorage } from './services/bookStorage';
import { parsePlainText } from './services/txtParser';
import { parseEpubFile } from './services/epubParser';
import { translateKnown } from '../../locales/knownMessages';
import { bookLevelName } from './utils/bookLevelName';
import { BookContinueDesk } from './components/BookContinueDesk';
import { BookFolioCard } from './components/BookFolioCard';
import { Button, EmptyState, FileDropZone, Input, PageHeader } from '../ui';
import styles from './css/BooksCatalog.module.css';

type FilterTab = 'ALL' | CEFRLevel | 'MY_BOOKS';

const FILTER_TABS: readonly FilterTab[] = ['ALL', 'A1', 'A2', 'B1', 'B2', 'C1', 'MY_BOOKS'];

export const BooksCatalogPage: React.FC = () => {
    usePixzenTheme();
    const intl = useIntl();
    const getLevelSubtitle = (level: CEFRLevel) => bookLevelName(intl, level);

    const [customBooks, setCustomBooks] = useState<Book[]>([]);
    const [progressMap, setProgressMap] = useState<Record<string, ReadingProgress>>({});
    const [activeFilter, setActiveFilter] = useState<FilterTab>('ALL');
    const [searchQuery, setSearchQuery] = useState('');
    const [isDragging, setIsDragging] = useState(false);
    const [isUploadExpanded, setIsUploadExpanded] = useState(false);
    const [isUploading, setIsUploading] = useState(false);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);

    const fileInputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        let isMounted = true;
        Promise.all([BookStorage.getCustomBooks(), BookStorage.getAllProgress()])
            .then(([storedCustomBooks, storedProgress]) => {
                if (isMounted) {
                    if (storedCustomBooks.length > 0) setCustomBooks(storedCustomBooks);
                    if (Object.keys(storedProgress).length > 0) setProgressMap(storedProgress);
                }
            })
            .catch(() => {});
        return () => {
            isMounted = false;
        };
    }, []);

    useEffect(() => {
        const handleDragEnter = (e: DragEvent) => {
            if (e.dataTransfer?.types.includes('Files')) setIsDragging(true);
        };
        window.addEventListener('dragenter', handleDragEnter);
        return () => window.removeEventListener('dragenter', handleDragEnter);
    }, []);

    const allBooks = useMemo(() => [...CURATED_BOOKS, ...customBooks], [customBooks]);

    const featuredDeskBook = useMemo(() => {
        const inProgressBooks = allBooks
            .filter((b) => (progressMap[b.id]?.scrollPercentage ?? 0) > 0)
            .sort((a, b) => (progressMap[b.id]?.lastReadAt ?? 0) - (progressMap[a.id]?.lastReadAt ?? 0));
        return inProgressBooks[0] || CURATED_BOOKS[0];
    }, [allBooks, progressMap]);

    const filteredBooks = useMemo(() => {
        return allBooks.filter((book) => {
            if (activeFilter === 'MY_BOOKS' && !book.isCustom) return false;
            if (activeFilter !== 'ALL' && activeFilter !== 'MY_BOOKS' && book.level !== activeFilter) return false;
            if (searchQuery.trim()) {
                const query = searchQuery.toLowerCase();
                return book.title.toLowerCase().includes(query) || book.author.toLowerCase().includes(query);
            }
            return true;
        });
    }, [allBooks, activeFilter, searchQuery]);

    const handleFileUpload = async (files: FileList | null) => {
        if (!files || files.length === 0) return;
        const file = files[0];
        const lowerName = file.name.toLowerCase();
        setIsUploading(true);
        setErrorMessage(null);

        try {
            let parsedBook: Book;
            if (lowerName.endsWith('.epub')) {
                parsedBook = await parseEpubFile(file, file.name);
            } else if (lowerName.endsWith('.txt')) {
                parsedBook = parsePlainText(await file.text(), file.name);
            } else {
                throw new Error(intl.formatMessage({ id: 'books.unsupportedFormat', defaultMessage: 'Please upload an .epub or .txt file.' }));
            }
            await BookStorage.saveCustomBook(parsedBook);
            setCustomBooks((prev) => [parsedBook, ...prev]);
            setActiveFilter('MY_BOOKS');
            setIsUploadExpanded(false);
        } catch (err: unknown) {
            setErrorMessage(err instanceof Error ? translateKnown(intl, err.message) : intl.formatMessage({ id: 'books.uploadFailed', defaultMessage: 'Failed to parse book file.' }));
        } finally {
            setIsUploading(false);
            setIsDragging(false);
            if (fileInputRef.current) fileInputRef.current.value = '';
        }
    };

    const handleDeleteCustomBook = useCallback(
        async (e: React.MouseEvent, bookId: string) => {
            e.preventDefault();
            e.stopPropagation();
            if (window.confirm(intl.formatMessage({ id: 'books.confirmDelete', defaultMessage: 'Are you sure you want to remove this book from your library?' }))) {
                await BookStorage.deleteCustomBook(bookId);
                setCustomBooks((prev) => prev.filter((b) => b.id !== bookId));
            }
        },
        [intl]
    );

    return (
        <div className={styles.catalogContainer}>
            <div className={styles.contentWrapper}>
                <PageHeader
                    title={
                        <>
                            <FormattedMessage id="books.catalogTitle" defaultMessage="Learn with" />{' '}
                            <span>
                                <FormattedMessage id="books.catalogHighlight" defaultMessage="Books" />
                            </span>
                        </>
                    }
                    subtitle={
                        <FormattedMessage
                            id="books.catalogSubtitle"
                            defaultMessage="Read adapted classics and modern stories curated by language proficiency, or upload your own e-books to read and save vocabulary in-context."
                        />
                    }
                    actions={
                        <Button
                            type="button"
                            variant="secondary"
                            onClick={() => setIsUploadExpanded((prev) => !prev)}
                        >
                            <Upload size={16} strokeWidth={1.75} aria-hidden="true" />
                            <FormattedMessage id="books.uploadBtn" defaultMessage="Upload Book" />
                        </Button>
                    }
                />

                {activeFilter === 'ALL' && !searchQuery.trim() && featuredDeskBook && (
                    <BookContinueDesk
                        book={featuredDeskBook}
                        progress={progressMap[featuredDeskBook.id]}
                        levelSubtitle={getLevelSubtitle}
                        onOpenUpload={() => setIsUploadExpanded((prev) => !prev)}
                    />
                )}

                {(isDragging || isUploadExpanded) && (
                    <div className={styles.dropzoneWrap}>
                        <FileDropZone
                            accept=".epub,.txt"
                            variant="light"
                            forceActive={isDragging}
                            isBusy={isUploading}
                            busyTitle={<FormattedMessage id="books.uploading" defaultMessage="Parsing and importing book..." />}
                            title={<FormattedMessage id="books.dropzonePrompt" defaultMessage="Drop your EPUB or TXT file here, or click to browse" />}
                            hint={<FormattedMessage id="books.dropzoneSupported" defaultMessage="Supports .epub and .txt with automatic chapter separation" />}
                            error={errorMessage}
                            onFilesSelected={(files) => handleFileUpload(files)}
                            onDragStateChange={setIsDragging}
                        />
                    </div>
                )}

                <input
                    ref={fileInputRef}
                    type="file"
                    accept=".epub,.txt"
                    className={styles.uploadInputHidden}
                    onChange={(e) => handleFileUpload(e.target.files)}
                />

                <div className={styles.controlBar}>
                    <div className={styles.levelFilters} role="group" aria-label={intl.formatMessage({ id: 'books.filterLabel', defaultMessage: 'Filter by level' })}>
                        {FILTER_TABS.map((tab) => (
                            <button
                                key={tab}
                                type="button"
                                aria-pressed={activeFilter === tab}
                                className={`${styles.filterTab} ${activeFilter === tab ? styles.filterTabActive : ''}`}
                                onClick={() => setActiveFilter(tab)}
                            >
                                {tab === 'ALL' && <FormattedMessage id="books.filterAll" defaultMessage="All Books" />}
                                {tab === 'MY_BOOKS' && (
                                    <>
                                        <FormattedMessage id="books.filterMyBooks" defaultMessage="My Uploads" />
                                        {customBooks.length > 0 && ` (${customBooks.length})`}
                                    </>
                                )}
                                {tab !== 'ALL' && tab !== 'MY_BOOKS' && tab}
                            </button>
                        ))}
                    </div>
                    <div className={styles.searchBox}>
                        <Search size={16} strokeWidth={1.75} className={styles.searchIcon} aria-hidden="true" />
                        <Input
                            type="text"
                            aria-label={intl.formatMessage({ id: 'books.searchPlaceholder', defaultMessage: 'Search by title or author' })}
                            placeholder={intl.formatMessage({ id: 'books.searchPlaceholder', defaultMessage: 'Search by title or author...' })}
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className={styles.searchInput}
                        />
                    </div>
                </div>

                {filteredBooks.length === 0 ? (
                    <EmptyState
                        icon={<BookIcon size={20} strokeWidth={1.75} />}
                        title={<FormattedMessage id="books.emptyTitle" defaultMessage="No books found" />}
                        description={
                            searchQuery ? (
                                <FormattedMessage id="books.emptySearch" defaultMessage="No titles or authors match your query." />
                            ) : activeFilter === 'MY_BOOKS' ? (
                                <FormattedMessage id="books.emptyCustom" defaultMessage="You haven't uploaded any custom books yet. Upload an EPUB or TXT file to start reading." />
                            ) : (
                                <FormattedMessage id="books.emptyFilter" defaultMessage="No books available in this level." />
                            )
                        }
                        action={
                            activeFilter === 'MY_BOOKS' ? (
                                <Button type="button" variant="primary" size="sm" onClick={() => setIsUploadExpanded(true)}>
                                    <FormattedMessage id="books.uploadBtn" defaultMessage="Upload Book" />
                                </Button>
                            ) : undefined
                        }
                    />
                ) : (
                    <div className={styles.bookGrid}>
                        {filteredBooks.map((book) => (
                            <BookFolioCard
                                key={book.id}
                                book={book}
                                progress={progressMap[book.id]}
                                levelSubtitle={getLevelSubtitle}
                                onDeleteCustomBook={handleDeleteCustomBook}
                            />
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
};

export default BooksCatalogPage;

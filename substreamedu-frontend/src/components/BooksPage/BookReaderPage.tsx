import React, { useState, useEffect, useContext, useCallback, useRef } from 'react';
import { useIntl } from 'react-intl';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { ChevronLeft, ChevronRight, BookOpen, Check } from 'lucide-react';
import { LanguageContext } from '../LanguageContext';
import { usePixzenTheme } from '../HomePage/pixzen/usePixzenTheme';
import { Book, ReadingProgress } from './types/book.types';
import { CURATED_BOOKS } from './data/curatedBooks';
import { BookStorage } from './services/bookStorage';
import { BookReaderHeader } from './components/BookReaderHeader';
import { BookContent, BookContentHandle } from './components/BookContent';
import { ChapterDrawer } from './components/ChapterDrawer';
import { FocusModeToggle } from '../ui/FocusModeToggle';
import styles from './css/BookReader.module.css';

export const BookReaderPage: React.FC = () => {
    usePixzenTheme();
    const intl = useIntl();
    const { bookId } = useParams<{ bookId: string }>();
    const navigate = useNavigate();
    const { learningLanguage, fluentLanguage } = useContext(LanguageContext);

    const bookContentRef = useRef<BookContentHandle>(null);

    const [book, setBook] = useState<Book | null>(null);
    const [currentChapterIndex, setCurrentChapterIndex] = useState(0);
    const [chapterPage, setChapterPage] = useState(1);
    const [startOnCover, setStartOnCover] = useState(true);
    const [fontSize, setFontSize] = useState<number>(16);
    const [isDrawerOpen, setIsDrawerOpen] = useState(false);
    const [isFocusMode, setIsFocusMode] = useState(false);
    const [isLoading, setIsLoading] = useState(true);

    useEffect(() => {
        if (!isFocusMode) return undefined;
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                setIsFocusMode(false);
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isFocusMode]);

    const loadBook = useCallback(async () => {
        if (!bookId) return;
        setIsLoading(true);

        try {
            // Check curated books first
            const curated = CURATED_BOOKS.find((b) => b.id === bookId);
            let activeBook: Book | null = curated || null;

            if (!activeBook) {
                // Check custom books in storage
                activeBook = await BookStorage.getCustomBook(bookId);
            }

            if (activeBook) {

                // Restore previous reading progress; fresh books open on the front cover
                const savedProgress = await BookStorage.getProgress(bookId);
                setBook(activeBook);
                setChapterPage(1);
                if (savedProgress && savedProgress.currentChapterId) {
                    const chIndex = activeBook.chapters.findIndex(
                        (c) => c.id === savedProgress.currentChapterId
                    );
                    if (chIndex >= 0) {
                        setCurrentChapterIndex(chIndex);
                        setChapterPage(savedProgress.chapterPage ?? 1);
                        setFontSize(savedProgress.fontSize ?? 16);
                        setStartOnCover(false);
                    } else {
                        setCurrentChapterIndex(0);
                        setStartOnCover(true);
                    }
                } else {
                    setCurrentChapterIndex(0);
                    setStartOnCover(true);
                }
            }
        } catch {
            // Keep default state
        } finally {
            setIsLoading(false);
        }
    }, [bookId]);

    useEffect(() => {
        loadBook();
    }, [loadBook]);

    const saveCurrentProgress = useCallback(
        async (chapterIdx: number, markCompleted: boolean = false) => {
            if (!book || !book.chapters[chapterIdx]) return;
            const chapter = book.chapters[chapterIdx];
            const isLastChapter = chapterIdx === book.chapters.length - 1;
            const progressPercentage = Math.round(
                ((chapterIdx + (markCompleted ? 1 : 0.5)) / book.chapters.length) * 100
            );

            const progress: ReadingProgress = {
                bookId: book.id,
                currentChapterId: chapter.id,
                chapterPage,
                fontSize,
                scrollPercentage: markCompleted ? 100 : Math.min(progressPercentage, 95),
                lastReadAt: Date.now(),
                isCompleted: markCompleted && isLastChapter,
            };

            await BookStorage.saveProgress(progress);
        },
        [book, chapterPage, fontSize]
    );

    useEffect(() => {
        if (book && book.chapters[currentChapterIndex]) {
            saveCurrentProgress(currentChapterIndex, false);
        }
    }, [book, currentChapterIndex, saveCurrentProgress]);

    const handleSelectChapter = useCallback(
        (index: number) => {
            if (!book || index < 0 || index >= book.chapters.length) return;
            setChapterPage(1);
            setCurrentChapterIndex(index);
            bookContentRef.current?.goToChapter(index, { animate: true });
        },
        [book]
    );

    const handleActiveChapterChange = useCallback((chapterIdx: number, page: number) => {
        setChapterPage(page);
        setCurrentChapterIndex(chapterIdx);
    }, []);

    const handleFinishBook = useCallback(() => {
        if (!book) return;
        const lastIndex = Math.max(0, book.chapters.length - 1);
        saveCurrentProgress(lastIndex, true);
        navigate('/books');
    }, [book, navigate, saveCurrentProgress]);

    const handleChangeFontSize = (delta: number) => {
        setFontSize((prev) => Math.min(26, Math.max(14, prev + delta)));
    };

    if (isLoading) {
        return (
            <div className={styles.readerContainer}>
                <div className={styles.readerStateBox}>
                    <BookOpen size={32} className={styles.readerLoadingIcon} />
                    <p className={styles.readerStateMono}>{intl.formatMessage({ id: 'books.opening', defaultMessage: 'Opening book...' })}</p>
                </div>
            </div>
        );
    }

    if (!book || book.chapters.length === 0) {
        return (
            <div className={styles.readerContainer}>
                <div className={styles.readerStateBox}>
                    <h2 className={styles.readerStateHeading}>{intl.formatMessage({ id: 'books.notFound', defaultMessage: 'Book Not Found' })}</h2>
                    <p className={styles.readerStateBody}>
                        {intl.formatMessage({ id: 'books.notFoundHint', defaultMessage: 'The requested book could not be loaded.' })}
                    </p>
                    <Link to="/books" className={styles.navChapterBtn}>
                        {intl.formatMessage({ id: 'books.backToLibrary', defaultMessage: 'Back to Library' })}
                    </Link>
                </div>
            </div>
        );
    }

    const currentChapter = book.chapters[currentChapterIndex] || book.chapters[0];
    const totalChapters = book.chapters.length;
    const progressPercentage = Math.round(((currentChapterIndex + 1) / totalChapters) * 100);

    return (
        <div
            className={`${styles.readerContainer} ${isFocusMode ? styles.focusModeActive : ''}`}
        >
            {!isFocusMode ? (
                <BookReaderHeader
                    bookTitle={book.title}
                    chapterTitle={currentChapter.title}
                    fontSize={fontSize}
                    onChangeFontSize={handleChangeFontSize}
                    onToggleDrawer={() => setIsDrawerOpen(true)}
                    progressPercentage={progressPercentage}
                    isFocusMode={isFocusMode}
                    onToggleFocusMode={() => setIsFocusMode((prev) => !prev)}
                />
            ) : (
                <div className={styles.focusExitFloating}>
                    <FocusModeToggle
                        active={isFocusMode}
                        onToggle={() => setIsFocusMode(false)}
                        activeLabel={intl.formatMessage({ id: 'books.focusOff', defaultMessage: 'Exit focus' })}
                        inactiveLabel={intl.formatMessage({ id: 'books.focusOn', defaultMessage: 'Focus' })}
                    />
                </div>
            )}

            <BookContent
                ref={bookContentRef}
                key={book.id}
                book={book}
                initialChapterIndex={currentChapterIndex}
                initialChapterPage={chapterPage}
                startOnCover={startOnCover}
                fontSize={fontSize}
                learningLanguage={learningLanguage || 'en'}
                fluentLanguage={fluentLanguage || 'en'}
                isKeyboardNavDisabled={isDrawerOpen}
                onActiveChapterChange={handleActiveChapterChange}
                onFinishBook={handleFinishBook}
            />

            {/* Chapter Navigation Footer */}
            <div className={styles.readerFooterWrapper}>
                <footer className={styles.readerFooter}>
                    <button
                        type="button"
                        className={styles.navChapterBtn}
                        onClick={() => handleSelectChapter(currentChapterIndex - 1)}
                        disabled={currentChapterIndex <= 0}
                    >
                        <ChevronLeft size={16} />
                        <span>{intl.formatMessage({ id: 'books.previousChapter', defaultMessage: 'Previous Chapter' })}</span>
                    </button>

                    <span className={styles.progressLabelCenter}>
                        {intl.formatMessage({ id: 'books.chapterPosition', defaultMessage: 'Chapter {current} of {total} ({percent}%)' }, { current: currentChapterIndex + 1, total: totalChapters, percent: progressPercentage })}
                    </span>

                    {currentChapterIndex >= totalChapters - 1 ? (
                        <button
                            type="button"
                            className={styles.navChapterBtn}
                            onClick={handleFinishBook}
                            data-tip={intl.formatMessage({ id: 'books.finish', defaultMessage: 'Finish Book' })}
                        >
                            <span>{intl.formatMessage({ id: 'books.finish', defaultMessage: 'Finish Book' })}</span>
                            <Check size={16} />
                        </button>
                    ) : (
                        <button
                            type="button"
                            className={styles.navChapterBtn}
                            onClick={() => handleSelectChapter(currentChapterIndex + 1)}
                        >
                            <span>{intl.formatMessage({ id: 'books.nextChapter', defaultMessage: 'Next Chapter' })}</span>
                            <ChevronRight size={16} />
                        </button>
                    )}
                </footer>
            </div>

            {/* Table of Contents Drawer */}
            <ChapterDrawer
                isOpen={isDrawerOpen}
                onClose={() => setIsDrawerOpen(false)}
                chapters={book.chapters}
                currentChapterIndex={currentChapterIndex}
                onSelectChapter={handleSelectChapter}
            />
        </div>
    );
};

export default BookReaderPage;

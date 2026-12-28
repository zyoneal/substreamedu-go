import React, { useState, useEffect, useContext, useCallback, useRef } from 'react';
import { useIntl } from 'react-intl';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
import { LanguageContext } from '../LanguageContext';
import { usePixzenTheme } from '../HomePage/pixzen/usePixzenTheme';
import { Book, ReadingProgress } from './types/book.types';
import { CURATED_BOOKS } from './data/curatedBooks';
import { BookStorage } from './services/bookStorage';
import { BookReaderHeader } from './components/BookReaderHeader';
import { BookContent, BookContentHandle } from './components/BookContent';
import { ChapterDrawer } from './components/ChapterDrawer';
import { COVER_POSITION, readingPosition } from './reader/reader.logic';
import { useReadingLight } from './reader/useReadingLight';
import room from '../shared/RoomPage.module.css';
import styles from './css/BookReader.module.css';

export const BookReaderPage: React.FC = () => {
    usePixzenTheme();
    const intl = useIntl();
    const { bookId } = useParams<{ bookId: string }>();
    const navigate = useNavigate();
    const { learningLanguage, fluentLanguage } = useContext(LanguageContext);

    const bookContentRef = useRef<BookContentHandle>(null);

    const [book, setBook] = useState<Book | null>(null);
    const [position, setPosition] = useState(COVER_POSITION);
    const { chapter: currentChapterIndex, page: chapterPage, pages: chapterPages, percent: progressPercentage } = position;
    const [startOnCover, setStartOnCover] = useState(true);
    const [fontSize, setFontSize] = useState<number>(18);
    const [isDrawerOpen, setIsDrawerOpen] = useState(false);
    const [isFocusMode, setIsFocusMode] = useState(false);
    const [isLoading, setIsLoading] = useState(true);
    useReadingLight(isFocusMode);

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

                const saved = await BookStorage.getProgress(bookId);
                const chapter = activeBook.chapters.findIndex(item => item.id === saved?.currentChapterId);
                setBook(activeBook);
                setFontSize(saved?.fontSize ?? 18);
                if (saved && !saved.isCompleted && chapter >= 0) {
                    setPosition({
                        chapter, page: saved.chapterPage ?? 1, pages: saved.chapterPages,
                        percent: saved.scrollPercentage,
                    });
                    setStartOnCover(false);
                } else {
                    setPosition(COVER_POSITION);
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
            const progress: ReadingProgress = {
                bookId: book.id,
                currentChapterId: chapter.id,
                chapterPage,
                chapterPages,
                fontSize,
                scrollPercentage: markCompleted ? 100 : progressPercentage,
                lastReadAt: Date.now(),
                isCompleted: markCompleted && isLastChapter,
            };

            await BookStorage.saveProgress(progress);
        },
        [book, chapterPage, chapterPages, fontSize, progressPercentage]
    );

    useEffect(() => {
        if (progressPercentage > 0 && book?.chapters[currentChapterIndex]) {
            saveCurrentProgress(currentChapterIndex, false);
        }
    }, [book, currentChapterIndex, progressPercentage, saveCurrentProgress]);

    const handleSelectChapter = useCallback(
        (index: number) => {
            if (!book || index < 0 || index >= book.chapters.length) return;
            setPosition(before => readingPosition(before, book.chapters.length, index, 1));
            bookContentRef.current?.goToChapter(index, { animate: true });
        },
        [book]
    );

    const handleActiveChapterChange = useCallback((chapterIdx: number, page: number, pages: number) => {
        if (book) setPosition(before => readingPosition(before, book.chapters.length, chapterIdx, page, pages));
    }, [book]);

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
            <section className={`${room.page} ${styles.state}`} data-room="book">
                <p className={room.wait} role="status">{intl.formatMessage({ id: 'books.opening', defaultMessage: 'Opening book...' })}</p>
            </section>
        );
    }

    if (!book || book.chapters.length === 0) {
        return (
            <section className={`${room.page} ${styles.state}`} data-room="book">
                <div className={room.message}>
                    <h1>{intl.formatMessage({ id: 'books.notFound', defaultMessage: 'Book Not Found' })}</h1>
                    <p>{intl.formatMessage({ id: 'books.notFoundHint', defaultMessage: 'The requested book could not be loaded.' })}</p>
                    <Link to="/books" className={room.boxButton}>
                        <ArrowLeft size={24} aria-hidden="true" />
                        {intl.formatMessage({ id: 'books.backToLibrary', defaultMessage: 'Back to Library' })}
                    </Link>
                </div>
            </section>
        );
    }

    const currentChapter = book.chapters[currentChapterIndex] || book.chapters[0];
    const totalChapters = book.chapters.length;

    const isLast = currentChapterIndex >= totalChapters - 1;

    return (
        <section className={`${room.page} ${styles.reader}`} data-room="book" data-focus={isFocusMode}>
            <BookReaderHeader
                bookTitle={book.title}
                chapterTitle={currentChapter.title}
                chapterPosition={intl.formatMessage({ id: 'books.chapterPosition', defaultMessage: 'Chapter {current} of {total} ({percent}%)' }, { current: currentChapterIndex + 1, total: totalChapters, percent: progressPercentage })}
                fontSize={fontSize}
                onChangeFontSize={handleChangeFontSize}
                onToggleDrawer={() => setIsDrawerOpen(true)}
                isFocusMode={isFocusMode}
                onToggleFocusMode={() => setIsFocusMode((prev) => !prev)}
            />

            <BookContent
                ref={bookContentRef}
                key={book.id}
                book={book}
                initialChapterIndex={currentChapterIndex}
                initialChapterPage={chapterPage}
                initialChapterPages={chapterPages}
                startOnCover={startOnCover}
                fontSize={fontSize}
                learningLanguage={learningLanguage || 'en'}
                fluentLanguage={fluentLanguage || 'en'}
                isKeyboardNavDisabled={isDrawerOpen}
                onActiveChapterChange={handleActiveChapterChange}
                onFinishBook={handleFinishBook}
                activeChapter={currentChapterIndex}
                navStart={
                    <button type="button" className={`${room.textButton} ${styles.chapterButton}`} onClick={() => handleSelectChapter(currentChapterIndex - 1)} disabled={currentChapterIndex <= 0}>
                        <ArrowLeft size={18} aria-hidden="true" />
                        {intl.formatMessage({ id: 'books.previousChapter', defaultMessage: 'Previous Chapter' })}
                    </button>
                }
                navEnd={
                    <button type="button" className={`${room.textButton} ${styles.chapterButton}`} onClick={() => (isLast ? handleFinishBook() : handleSelectChapter(currentChapterIndex + 1))}>
                        {isLast
                            ? intl.formatMessage({ id: 'books.finish', defaultMessage: 'Finish Book' })
                            : intl.formatMessage({ id: 'books.nextChapter', defaultMessage: 'Next Chapter' })}
                        {isLast ? <Check size={18} aria-hidden="true" /> : <ArrowRight size={18} aria-hidden="true" />}
                    </button>
                }
            />

            {/* Table of Contents Drawer */}
            <ChapterDrawer
                isOpen={isDrawerOpen}
                onClose={() => setIsDrawerOpen(false)}
                chapters={book.chapters}
                currentChapterIndex={currentChapterIndex}
                onSelectChapter={handleSelectChapter}
            />
        </section>
    );
};

export default BookReaderPage;

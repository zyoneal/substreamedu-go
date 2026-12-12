import React from 'react';
import { Link } from 'react-router-dom';
import { FormattedMessage } from 'react-intl';
import { ArrowRight, Upload } from 'lucide-react';
import { Book, CEFRLevel, ReadingProgress } from '../types/book.types';
import { Badge, Button } from '../../ui';
import styles from '../css/BooksCatalog.module.css';

interface BookContinueDeskProps {
    book: Book;
    progress?: ReadingProgress;
    levelSubtitle: (level: CEFRLevel) => string;
    onOpenUpload: () => void;
}

export const BookContinueDesk: React.FC<BookContinueDeskProps> = ({
    book,
    progress,
    levelSubtitle,
    onOpenUpload,
}) => {
    const percentage = progress ? Math.min(100, Math.round(progress.scrollPercentage)) : 0;
    const isStarted = percentage > 0;

    const currentChapter =
        (progress?.currentChapterId &&
            book.chapters.find((ch) => ch.id === progress.currentChapterId)) ||
        book.chapters[0];

    const rawExcerpt = currentChapter?.content
        ? currentChapter.content
              .split('\n')
              .map((line) => line.trim())
              .filter(Boolean)
              .slice(0, 2)
              .join(' ')
        : book.description;

    const coverStyle: React.CSSProperties = book.coverGradient
        ? { background: book.coverGradient }
        : {};

    return (
        <section
            className={styles.readingDesk}
            aria-label={isStarted ? 'Continue Reading' : 'Featured Reading'}
            data-testid="book-continue-desk"
        >
            <div className={styles.deskLeft}>
                <div className={styles.deskBookCover} style={coverStyle} aria-hidden="true">
                    <span className={styles.coverEditionStamp}>{book.level}</span>
                    <span className={styles.coverMiniAuthor}>{book.author}</span>
                </div>

                <div className={styles.deskInfo}>
                    <div className={styles.deskMetaRow}>
                        <Badge variant={isStarted ? 'srs-learning' : 'default'}>
                            {isStarted ? (
                                <FormattedMessage
                                    id="books.deskContinueBadge"
                                    defaultMessage="Continue Reading"
                                />
                            ) : (
                                <FormattedMessage
                                    id="books.deskFeaturedBadge"
                                    defaultMessage="Recommended Start"
                                />
                            )}
                        </Badge>
                        <span className={styles.deskTelemetry}>
                            {book.isCustom
                                ? 'Custom'
                                : `${book.level} · ${levelSubtitle(book.level)}`}
                            {' · '}
                            {book.estimatedMinutes} min
                            {' · '}
                            {book.chapters.length} ch
                        </span>
                    </div>

                    <h2 className={styles.deskBookTitle}>
                        {isStarted
                            ? `Resume: ${book.title}`
                            : `${book.title} — ${currentChapter?.title || 'Chapter 1'}`}
                    </h2>
                    <p className={styles.deskBookAuthor}>{book.author}</p>

                    <div className={styles.deskActionRow}>
                        <Button asChild variant="accent">
                            <Link to={`/books/${book.id}`}>
                                <span>
                                    {isStarted ? (
                                        <FormattedMessage
                                            id="books.continueReadingBtn"
                                            defaultMessage="Continue Chapter"
                                        />
                                    ) : (
                                        <FormattedMessage
                                            id="books.startReadingBtn"
                                            defaultMessage="Open Chapter 1"
                                        />
                                    )}
                                </span>
                                <ArrowRight size={16} strokeWidth={1.75} aria-hidden="true" />
                            </Link>
                        </Button>

                        {isStarted ? (
                            <div className={styles.deskProgressInline}>
                                <div className={styles.deskProgressTrack}>
                                    <div
                                        className={styles.deskProgressFill}
                                        style={{ width: `${percentage}%` }}
                                    />
                                </div>
                                <span className={styles.deskProgressText}>
                                    {percentage}% completed
                                </span>
                            </div>
                        ) : (
                            <Button type="button" variant="secondary" onClick={onOpenUpload}>
                                <Upload size={16} strokeWidth={1.75} aria-hidden="true" />
                                <span>
                                    <FormattedMessage
                                        id="books.uploadOwnEpub"
                                        defaultMessage="Or upload EPUB / TXT"
                                    />
                                </span>
                            </Button>
                        )}
                    </div>
                </div>
            </div>

            {currentChapter && (
                <Link
                    to={`/books/${book.id}`}
                    className={styles.deskExcerpt}
                    aria-label={`Preview ${currentChapter.title}`}
                >
                    <div className={styles.excerptHeader}>
                        <span className={styles.excerptChapterTag}>{currentChapter.title}</span>
                        <span className={styles.excerptHint}>Click any word to translate</span>
                    </div>
                    <p className={styles.excerptBody}>“{rawExcerpt}”</p>
                </Link>
            )}
        </section>
    );
};

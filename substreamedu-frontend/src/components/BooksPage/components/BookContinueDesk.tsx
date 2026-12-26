import React from 'react';
import { Link } from 'react-router-dom';
import { FormattedMessage, useIntl } from 'react-intl';
import { ArrowRight } from 'lucide-react';
import { Book, CEFRLevel, ReadingProgress } from '../types/book.types';
import { Button } from '../../ui';
import { translateKnown } from '../../../locales/knownMessages';
import styles from '../css/BooksCatalog.module.css';

interface BookContinueDeskProps {
    book: Book;
    progress?: ReadingProgress;
    levelSubtitle: (level: CEFRLevel) => string;
}

export const BookContinueDesk: React.FC<BookContinueDeskProps> = ({
    book,
    progress,
    levelSubtitle,
}) => {
    const intl = useIntl();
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
            aria-label={isStarted
                ? intl.formatMessage({ id: 'books.deskContinueBadge', defaultMessage: 'Continue Reading' })
                : intl.formatMessage({ id: 'books.deskFeaturedBadge', defaultMessage: 'Recommended Start' })}
            data-testid="book-continue-desk"
        >
            <div className={styles.deskLeft}>
                <div className={styles.deskBookCover} style={coverStyle} aria-hidden="true">
                    {!book.isCustom && <span className={styles.coverEditionStamp}>{book.level}</span>}
                </div>

                <div className={styles.deskInfo}>
                    <div className={styles.deskMetaRow}>
                        <span>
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
                        </span>
                        <span className={styles.deskTelemetry}>
                            {book.isCustom
                                ? intl.formatMessage({ id: 'books.custom', defaultMessage: 'Custom' })
                                : <><span className="sr-only">{book.level} </span>{levelSubtitle(book.level)}</>}
                            {', '}
                            {intl.formatMessage({ id: 'books.minutes', defaultMessage: '{count} min' }, { count: book.estimatedMinutes })}
                            {', '}
                            {intl.formatMessage({ id: 'books.chapterCount', defaultMessage: '{count, plural, one {# chapter} other {# chapters}}' }, { count: book.chapters.length })}
                        </span>
                    </div>

                    <h2 className={styles.deskBookTitle}>
                        {isStarted
                            ? intl.formatMessage({ id: 'books.resume', defaultMessage: 'Resume: {title}' }, { title: book.title })
                            : book.title}
                    </h2>
                    <p className={styles.deskBookAuthor}>{translateKnown(intl, book.author)}</p>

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

                        {isStarted && (
                            <div className={styles.deskProgressInline}>
                                <div className={styles.deskProgressTrack}>
                                    <div
                                        className={styles.deskProgressFill}
                                        style={{ width: `${percentage}%` }}
                                    />
                                </div>
                                <span className={styles.deskProgressText}>
                                    {intl.formatMessage({ id: 'books.percentDone', defaultMessage: '{percent}% completed' }, { percent: percentage })}
                                </span>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {currentChapter && (
                <Link
                    to={`/books/${book.id}`}
                    className={styles.deskExcerpt}
                    aria-label={intl.formatMessage({ id: 'books.previewChapter', defaultMessage: 'Preview {title}' }, { title: currentChapter.title })}
                >
                    <div className={styles.excerptHeader}>
                        <span className={styles.excerptChapterTag}>{currentChapter.title}</span>
                    </div>
                    <p className={styles.excerptBody}>“{rawExcerpt}”</p>
                </Link>
            )}
        </section>
    );
};

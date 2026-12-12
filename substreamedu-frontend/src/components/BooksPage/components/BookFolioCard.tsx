import React from 'react';
import { Link } from 'react-router-dom';
import { FormattedMessage, useIntl } from 'react-intl';
import { Trash2, ArrowUpRight } from 'lucide-react';
import { Book, CEFRLevel, ReadingProgress } from '../types/book.types';
import { Badge } from '../../ui';
import styles from '../css/BooksCatalog.module.css';

interface BookFolioCardProps {
    book: Book;
    progress?: ReadingProgress;
    levelSubtitle: (level: CEFRLevel) => string;
    onDeleteCustomBook: (e: React.MouseEvent, bookId: string) => void;
}

export const BookFolioCard: React.FC<BookFolioCardProps> = ({
    book,
    progress,
    levelSubtitle,
    onDeleteCustomBook,
}) => {
    const intl = useIntl();
    const percentage = progress ? Math.min(100, Math.round(progress.scrollPercentage)) : 0;
    const isStarted = percentage > 0;

    const coverStyle: React.CSSProperties = book.coverGradient
        ? { background: book.coverGradient }
        : {};

    return (
        <article className={styles.bookItem}>
            <div className={styles.bookTop}>
                <Link
                    to={`/books/${book.id}`}
                    className={styles.bookCoverMini}
                    style={coverStyle}
                    tabIndex={-1}
                    aria-hidden="true"
                >
                    <span className={styles.coverEditionStamp}>
                        {book.isCustom ? 'EPUB' : book.level}
                    </span>
                    <span className={styles.coverMiniAuthor}>{book.author}</span>
                </Link>

                <div className={styles.bookDossier}>
                    <div className={styles.dossierMetaTop}>
                        <Badge variant="cefr">
                            {book.isCustom ? 'Custom' : book.level}
                        </Badge>
                        <span className={styles.cardMeta}>
                            {!book.isCustom && `${levelSubtitle(book.level)} · `}
                            {book.estimatedMinutes} min · {book.chapters.length} ch
                        </span>
                    </div>

                    <h2 className={styles.bookTitle}>
                        <Link to={`/books/${book.id}`} className={styles.bookTitleLink}>
                            {book.title}
                        </Link>
                    </h2>
                    <p className={styles.bookAuthor}>{book.author}</p>
                    <p className={styles.bookDescription}>{book.description}</p>
                </div>
            </div>

            <div className={styles.bookFooter}>
                {isStarted ? (
                    <div className={styles.progressContainer}>
                        <span className={styles.progressLabel}>
                            {percentage}% completed
                        </span>
                        <div className={styles.progressBarBg}>
                            <div
                                className={styles.progressBarFill}
                                style={{ width: `${percentage}%` }}
                            />
                        </div>
                    </div>
                ) : (
                    <span className={styles.wordCountMeta}>
                        {book.totalWords.toLocaleString()} words
                    </span>
                )}

                <div className={styles.footerActions}>
                    {book.isCustom && (
                        <button
                            type="button"
                            className={styles.deleteButton}
                            onClick={(e) => onDeleteCustomBook(e, book.id)}
                            title={intl.formatMessage({
                                id: 'books.deleteTitle',
                                defaultMessage: 'Delete book',
                            })}
                            aria-label="Delete book"
                        >
                            <Trash2 size={16} strokeWidth={1.75} aria-hidden="true" />
                        </button>
                    )}
                    <Link to={`/books/${book.id}`} className={styles.readLink}>
                        <span>
                            {isStarted ? (
                                <FormattedMessage id="books.continue" defaultMessage="Continue" />
                            ) : (
                                <FormattedMessage id="books.read" defaultMessage="Read" />
                            )}
                        </span>
                        <ArrowUpRight size={16} strokeWidth={1.75} aria-hidden="true" />
                    </Link>
                </div>
            </div>
        </article>
    );
};

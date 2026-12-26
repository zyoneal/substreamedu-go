import React from 'react';
import { useIntl } from 'react-intl';
import { Link } from 'react-router-dom';
import { ArrowLeft, List, Moon, Sun } from 'lucide-react';
import styles from '../css/BookReader.module.css';

interface BookReaderHeaderProps {
    bookTitle: string;
    chapterTitle: string;
    chapterPosition: string;
    fontSize: number;
    onChangeFontSize: (delta: number) => void;
    onToggleDrawer: () => void;
    isFocusMode: boolean;
    onToggleFocusMode: () => void;
}

/** One line over the book: the way back, where the reader is, and the tools. */
export const BookReaderHeader: React.FC<BookReaderHeaderProps> = ({
    bookTitle, chapterTitle, chapterPosition, fontSize, onChangeFontSize, onToggleDrawer, isFocusMode, onToggleFocusMode,
}) => {
    const intl = useIntl();
    const smaller = intl.formatMessage({ id: 'books.fontSmaller', defaultMessage: 'Decrease font size' });
    const larger = intl.formatMessage({ id: 'books.fontLarger', defaultMessage: 'Increase font size' });
    const contents = intl.formatMessage({ id: 'books.contents', defaultMessage: 'Table of Contents' });

    return (
        <header className={styles.tools}>
            <Link to="/books" className={styles.tool} aria-label={intl.formatMessage({ id: 'books.backToCatalog', defaultMessage: 'Back to catalog' })}>
                <ArrowLeft size={22} aria-hidden="true" />
            </Link>
            <div className={styles.where}>
                <h1 lang="en">{bookTitle}</h1>
                <p><span lang="en">{chapterTitle}</span> · {chapterPosition}</p>
            </div>
            <button type="button" className={`${styles.tool} ${styles.smaller}`} onClick={() => onChangeFontSize(-2)} disabled={fontSize <= 14} data-tip={smaller} aria-label={smaller}>A</button>
            <button type="button" className={`${styles.tool} ${styles.larger}`} onClick={() => onChangeFontSize(2)} disabled={fontSize >= 26} data-tip={larger} aria-label={larger}>A</button>
            <button type="button" className={styles.tool} aria-pressed={isFocusMode} onClick={onToggleFocusMode}>
                {isFocusMode ? <Sun size={20} aria-hidden="true" /> : <Moon size={20} aria-hidden="true" />}
                <span>{isFocusMode
                    ? intl.formatMessage({ id: 'shelf.lightOn', defaultMessage: 'Switch on the light' })
                    : intl.formatMessage({ id: 'shelf.lightOff', defaultMessage: 'Switch off the light' })}</span>
            </button>
            <button type="button" className={styles.tool} onClick={onToggleDrawer} aria-label={contents}>
                <List size={22} aria-hidden="true" />
                <span>{intl.formatMessage({ id: 'books.chapters', defaultMessage: 'Chapters' })}</span>
            </button>
        </header>
    );
};

export default BookReaderHeader;

import React from 'react';
import { useIntl } from 'react-intl';
import { Link } from 'react-router-dom';
import { ArrowLeft, List, Minus, Plus } from 'lucide-react';
import { FocusModeToggle } from '../../ui/FocusModeToggle';
import styles from '../css/BookReader.module.css';

interface BookReaderHeaderProps {
    bookTitle: string;
    chapterTitle: string;
    fontSize: number;
    onChangeFontSize: (delta: number) => void;
    onToggleDrawer: () => void;
    progressPercentage: number;
    isFocusMode?: boolean;
    onToggleFocusMode?: () => void;
}

export const BookReaderHeader: React.FC<BookReaderHeaderProps> = ({
    bookTitle,
    chapterTitle,
    fontSize,
    onChangeFontSize,
    onToggleDrawer,
    progressPercentage,
    isFocusMode = false,
    onToggleFocusMode,
}) => {
    const intl = useIntl();

    return (
        <header className={styles.readerHeader}>
            <div className={styles.headerLeft}>
                <Link to="/books" className={styles.backLink} aria-label={intl.formatMessage({ id: 'books.backToCatalog', defaultMessage: 'Back to catalog' })}>
                    <ArrowLeft size={16} strokeWidth={1.75} aria-hidden="true" />
                </Link>
                <div className={styles.headerTitleGroup}>
                    <h1 className={styles.bookHeaderTitle}>{bookTitle}</h1>
                    <p className={styles.chapterHeaderSubtitle}>{chapterTitle}</p>
                </div>
            </div>

            <div className={styles.headerRight}>
                {/* Font Size Scaling Controls */}
                <button
                    type="button"
                    className={styles.fontControlBtn}
                    onClick={() => onChangeFontSize(-2)}
                    disabled={fontSize <= 14}
                    data-tip={intl.formatMessage({ id: 'books.fontSmaller', defaultMessage: 'Decrease font size' })}
                    aria-label={intl.formatMessage({ id: 'books.fontSmaller', defaultMessage: 'Decrease font size' })}
                >
                    <Minus size={14} strokeWidth={1.75} aria-hidden="true" />
                </button>
                <span className={styles.fontSizeLabel}>
                    {fontSize}px
                </span>
                <button
                    type="button"
                    className={styles.fontControlBtn}
                    onClick={() => onChangeFontSize(2)}
                    disabled={fontSize >= 26}
                    data-tip={intl.formatMessage({ id: 'books.fontLarger', defaultMessage: 'Increase font size' })}
                    aria-label={intl.formatMessage({ id: 'books.fontLarger', defaultMessage: 'Increase font size' })}
                >
                    <Plus size={14} strokeWidth={1.75} aria-hidden="true" />
                </button>

                {/* Focus Mode Toggle */}
                {onToggleFocusMode && (
                    <FocusModeToggle
                        active={isFocusMode}
                        onToggle={onToggleFocusMode}
                        activeLabel={intl.formatMessage({ id: 'books.focusOff', defaultMessage: 'Exit focus' })}
                        inactiveLabel={intl.formatMessage({ id: 'books.focusOn', defaultMessage: 'Focus' })}
                    />
                )}

                {/* Table of Contents Drawer Toggle */}
                <button
                    type="button"
                    className={styles.headerPillBtn}
                    onClick={onToggleDrawer}
                    data-tip={intl.formatMessage({ id: 'books.contents', defaultMessage: 'Table of Contents' })}
                    aria-label={intl.formatMessage({ id: 'books.contents', defaultMessage: 'Table of Contents' })}
                >
                    <List size={16} strokeWidth={1.75} aria-hidden="true" />
                    <span className="hidden sm:inline">{intl.formatMessage({ id: 'books.chapters', defaultMessage: 'Chapters' })}</span>
                </button>
            </div>

            {/* Reading Progress Top Bar */}
            <div
                className={styles.progressBarTop}
                style={{ width: `${Math.min(100, Math.max(0, progressPercentage))}%` }}
            />
        </header>
    );
};

export default BookReaderHeader;

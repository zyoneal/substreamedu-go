import React from 'react';
import { useIntl } from 'react-intl';
import { X, Check } from 'lucide-react';
import { Chapter } from '../types/book.types';
import styles from '../css/BookReader.module.css';

interface ChapterDrawerProps {
    isOpen: boolean;
    onClose: () => void;
    chapters: Chapter[];
    currentChapterIndex: number;
    onSelectChapter: (index: number) => void;
}

export const ChapterDrawer: React.FC<ChapterDrawerProps> = ({
    isOpen,
    onClose,
    chapters,
    currentChapterIndex,
    onSelectChapter
}) => {
    const intl = useIntl();

    if (!isOpen) return null;

    return (
        <div
            className={styles.drawerOverlay}
            onMouseDown={(e) => {
                if (e.target === e.currentTarget) onClose();
            }}
        >
            <aside className={styles.drawerContent}>
                <div className={styles.drawerHeader}>
                    <h2 className={styles.drawerTitle}>{intl.formatMessage({ id: 'books.contents', defaultMessage: 'Table of Contents' })}</h2>
                    <button type="button" className={styles.closeBtn} onClick={onClose} aria-label={intl.formatMessage({ id: 'books.closeContents', defaultMessage: 'Close chapter list' })}>
                        <X size={16} strokeWidth={1.75} aria-hidden="true" />
                    </button>
                </div>

                <ul className={styles.chapterList}>
                    {chapters.map((ch, idx) => {
                        const isActive = idx === currentChapterIndex;
                        const isPast = idx < currentChapterIndex;

                        return (
                            <li key={ch.id}>
                                <button
                                    type="button"
                                    className={`${styles.chapterItem} ${isActive ? styles.chapterItemActive : ''}`}
                                    onClick={() => {
                                        onSelectChapter(idx);
                                        onClose();
                                    }}
                                >
                                    <div className="flex items-center justify-between gap-2">
                                        <h3 className={styles.chapterItemTitle}>{ch.title}</h3>
                                        {isPast && <Check size={14} strokeWidth={1.75} className="text-success flex-shrink-0" aria-hidden="true" />}
                                    </div>
                                    <p className={styles.chapterItemWords}>{intl.formatMessage({ id: 'common.wordCount', defaultMessage: '{count, plural, one {# word} other {# words}}' }, { count: ch.wordCount })}</p>
                                </button>
                            </li>
                        );
                    })}
                </ul>
            </aside>
        </div>
    );
};

export default ChapterDrawer;

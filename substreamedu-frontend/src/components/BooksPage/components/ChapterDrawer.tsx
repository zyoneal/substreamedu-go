import React from 'react';
import { useIntl } from 'react-intl';
import { Check } from 'lucide-react';
import { Modal } from '../../ui/modal';
import { Chapter } from '../types/book.types';
import styles from '../css/BookReader.module.css';

interface ChapterDrawerProps {
    isOpen: boolean;
    onClose: () => void;
    chapters: Chapter[];
    currentChapterIndex: number;
    onSelectChapter: (index: number) => void;
}

/** The contents of the book in a window of its room. */
export const ChapterDrawer: React.FC<ChapterDrawerProps> = ({ isOpen, onClose, chapters, currentChapterIndex, onSelectChapter }) => {
    const intl = useIntl();
    return (
        <Modal isOpen={isOpen} onClose={onClose} tone="book">
            <Modal.Header title={intl.formatMessage({ id: 'books.contents', defaultMessage: 'Table of Contents' })} onClose={onClose} />
            <Modal.Body>
                <ol className={styles.contents}>
                    {chapters.map((chapter, index) => (
                        <li key={chapter.id}>
                            <button type="button" aria-current={index === currentChapterIndex || undefined}
                                onClick={() => { onSelectChapter(index); onClose(); }}>
                                <span lang="en">{chapter.title}</span>
                                {index < currentChapterIndex && <Check size={20} aria-hidden="true" />}
                                <small>{intl.formatMessage({ id: 'common.wordCount', defaultMessage: '{count, plural, one {# word} other {# words}}' }, { count: chapter.wordCount })}</small>
                            </button>
                        </li>
                    ))}
                </ol>
            </Modal.Body>
        </Modal>
    );
};

export default ChapterDrawer;

import React from 'react';
import { useIntl } from 'react-intl';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, BookOpen, Clock3, Trash2 } from 'lucide-react';
import { translateKnown } from '../../../locales/knownMessages';
import { Button } from '../../ui/button';
import type { Book, ReadingProgress } from '../types/book.types';
import { bookLevelName } from '../utils/bookLevelName';
import { percentRead } from './shelf.logic';
import room from '../../shared/RoomPage.module.css';
import styles from './Catalog.module.css';

interface Props {
  book: Book;
  progress?: ReadingProgress;
  at: number;
  total: number;
  onStep: (index: number) => void;
  onOpen: (id: string) => void;
  onRemove: (book: Book) => void;
}

export function BookCaption({ book, progress, at, total, onStep, onOpen, onRemove }: Props) {
  const intl = useIntl();
  const read = percentRead(progress);
  const resume = read > 0 && !progress?.isCompleted;
  return (
    <div id="book-caption" className={styles.caption}>
      <div className={styles.info} aria-live="polite" aria-atomic="true">
        <h2 lang={book.isCustom ? undefined : 'en'} dir="auto">{book.title}</h2>
        <p className={styles.author} dir="auto">{translateKnown(intl, book.author)}</p>
        <p className={styles.meta}>
          {!book.isCustom && <strong>{book.level} · {bookLevelName(intl, book.level)}</strong>}
          <span><BookOpen aria-hidden="true" />{intl.formatMessage({ id: 'books.chapterCount', defaultMessage: '{count, plural, one {# chapter} other {# chapters}}' }, { count: book.chapters.length })}</span>
          <span><Clock3 aria-hidden="true" />{intl.formatMessage({ id: 'books.minutes', defaultMessage: '{count} min' }, { count: book.estimatedMinutes })}</span>
        </p>
        {read > 0 && <div className={styles.progress}>
          <progress value={read} max={100} aria-hidden="true" />
          {intl.formatMessage({ id: 'books.percentDone', defaultMessage: '{percent}% completed' }, { percent: read })}
        </div>}
      </div>
      {!book.isCustom && <p className={styles.description} lang="en">{book.description}</p>}
      <div className={styles.controls}>
        <Button asChild variant="ghost" className={styles.read}>
          <Link to={`/books/${book.id}`} onClick={event => {
            if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            onOpen(book.id);
          }}>
            {resume ? intl.formatMessage({ id: 'books.continue', defaultMessage: 'Continue' }) : intl.formatMessage({ id: 'books.read', defaultMessage: 'Read' })}
            <ArrowRight aria-hidden="true" />
          </Link>
        </Button>
        {total > 1 && (
          <span className={room.steps}>
            <button type="button" disabled={at === 0} onClick={() => onStep(at - 1)} aria-label={intl.formatMessage({ id: 'shelf.previous', defaultMessage: 'Previous book' })}><ArrowLeft aria-hidden="true" /></button>
            <span>{at + 1} / {total}</span>
            <button type="button" disabled={at === total - 1} onClick={() => onStep(at + 1)} aria-label={intl.formatMessage({ id: 'shelf.next', defaultMessage: 'Next book' })}><ArrowRight aria-hidden="true" /></button>
          </span>
        )}
        {book.isCustom && (
          <button type="button" className={room.textButton} onClick={() => onRemove(book)}>
            <Trash2 size={18} aria-hidden="true" />{intl.formatMessage({ id: 'books.deleteTitle', defaultMessage: 'Delete book' })}
          </button>
        )}
      </div>
    </div>
  );
}

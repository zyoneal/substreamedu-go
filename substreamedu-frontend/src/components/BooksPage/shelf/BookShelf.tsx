import React, { CSSProperties, KeyboardEvent, ReactNode, useLayoutEffect, useRef, useState } from 'react';
import { useIntl } from 'react-intl';
import { translateKnown } from '../../../locales/knownMessages';
import type { Book, ReadingProgress } from '../types/book.types';
import { BookCover, shadeClass } from './BookCover';
import { COVER, layoutShelf, percentRead, Place, shadeOf } from './shelf.logic';
import styles from './BookShelf.module.css';

interface Props {
  books: readonly Book[];
  progress: Readonly<Record<string, ReadingProgress>>;
  chosen: string;
  onChoose: (id: string) => void;
  /** The chosen book is pressed once more. */
  onOpen: (id: string) => void;
  /** It comes forward and the others leave the shelf. */
  leaving: boolean;
  /** Has just been put on the shelf: it falls from above. */
  added: string | null;
  labelOf: (book: Book) => string;
  /** The controls below the shelf do not move when the selection changes. */
  children: ReactNode;
}

/** Books as solid volumes on a shelf: the chosen one turns its cover to the visitor (Spec 214). */
export function BookShelf({ books, progress, chosen, onChoose, onOpen, leaving, added, labelOf, children }: Props) {
  const intl = useIntl();
  const strip = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, tallest: 360 });

  useLayoutEffect(() => {
    const el = strip.current;
    if (!el) return;
    const measure = () => {
      const width = el.clientWidth;
      const height = window.innerHeight;
      // Leave room for the filters above the shelf when the catalogue is stacked.
      const stacked = window.innerWidth <= 760 || (window.innerWidth <= 1024 && window.innerWidth <= height);
      const limit = stacked ? Math.min(height * 0.32 - 18, (height - 424) / 1.41) : (height - 380) / 1.26;
      setSize({ width, tallest: Math.max(152, Math.min(450, limit, width * 0.78)) });
    };
    measure();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    observer?.observe(el);
    window.addEventListener('resize', measure);
    return () => { observer?.disconnect(); window.removeEventListener('resize', measure); };
  }, []);

  const { places, labels, height, width, offset, inset } = layoutShelf(books, chosen, size.width, size.tallest, labelOf);
  useLayoutEffect(() => {
    // Keep the viewport on the turned cover, including a resumed book at the far end.
    if (strip.current) strip.current.scrollLeft = offset;
  }, [offset, chosen, size.width]);

  const walk = (event: KeyboardEvent) => {
    if (!(event.target as Element).hasAttribute('data-book')) return;
    const at = books.findIndex(({ id }) => id === chosen);
    const next = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: books.length - 1 }[event.key];
    if (next === undefined || !books[next] || event.altKey || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    onChoose(books[next].id);
    strip.current?.querySelectorAll<HTMLElement>('[data-book]')[next]?.focus({ preventScroll: true });
  };

  const volume = ({ book, thick, left }: Place, index: number) => {
    const isChosen = book.id === chosen;
    const read = percentRead(progress[book.id]);
    const letters = Math.max(1, Array.from(book.title).length);
    return (
      <li key={book.id} className={`${shadeClass} ${styles.place}`} data-chosen={isChosen} data-added={book.id === added} data-shade={shadeOf(book)}
        style={{ '--left': left, '--thick': thick, '--i': Math.min(index, 6), '--read': read / 100 } as CSSProperties}>
        <div className={styles.arrival}>
          <div className={styles.volume}>
            <span className={styles.back} />
            <span className={styles.pages} />
            {read > 0 && <span className={styles.ribbon} />}
            <BookCover book={book} className={styles.cover} />
            <span className={styles.spine} aria-hidden="true">
              <span style={{ '--name': letters } as CSSProperties}>{book.title}</span>
            </span>
            <button type="button" className={styles.press} data-book={book.id} aria-pressed={isChosen} aria-controls="book-caption" tabIndex={isChosen ? 0 : -1} disabled={leaving}
              aria-label={`${book.title}, ${translateKnown(intl, book.author)}`} onClick={() => (isChosen ? onOpen(book.id) : onChoose(book.id))} />
          </div>
        </div>
      </li>
    );
  };

  return (
    <div className={styles.view} data-leaving={leaving}
      style={{ '--h': `${height}px`, '--cover': COVER, '--inset': `${inset}px` } as CSSProperties}>
      <div className={styles.strip} ref={strip} onKeyDown={walk}>
        <div className={styles.row} style={{ width }}>
          <span className={styles.top} />
          <ul aria-label={intl.formatMessage({ id: 'shelf.books', defaultMessage: 'Books on the shelf' })}>{places.map(volume)}</ul>
          <div className={styles.edge} aria-hidden="true">
            {labels.map(({ text, left }) => <span key={text} style={{ '--left': left } as CSSProperties}>{text}</span>)}
          </div>
        </div>
      </div>
      {children}
    </div>
  );
}

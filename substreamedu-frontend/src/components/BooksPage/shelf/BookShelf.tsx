import React, { CSSProperties, KeyboardEvent, ReactNode, useLayoutEffect, useRef, useState } from 'react';
import { useIntl } from 'react-intl';
import { translateKnown } from '../../../locales/knownMessages';
import type { Book, ReadingProgress } from '../types/book.types';
import { BookCover, shadeClass } from './BookCover';
import { COVER, percentRead, Place, shadeOf, shelvesOf } from './shelf.logic';
import styles from './BookShelf.module.css';

interface Props {
  books: readonly Book[];
  progress: Readonly<Record<string, ReadingProgress>>;
  chosen: string | null;
  onChoose: (id: string) => void;
  /** The chosen book is pressed once more. */
  onOpen: (id: string) => void;
  /** It comes forward and the others leave the shelf. */
  leaving: boolean;
  /** A file is held over the page: the books make room for it. */
  waiting: boolean;
  /** Has just been put on the shelf: it falls from above. */
  added: string | null;
  labelOf: (book: Book) => string;
  /** Stands under the shelf with the chosen book. */
  children: ReactNode;
}

const NARROW = 620;

/** Books as solid volumes on a shelf: the chosen one turns its cover to the visitor (Spec 214). */
export function BookShelf({ books, progress, chosen, onChoose, onOpen, leaving, waiting, added, labelOf, children }: Props) {
  const intl = useIntl();
  const view = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, tallest: 380 });

  useLayoutEffect(() => {
    const measure = () => {
      const width = view.current?.clientWidth ?? 0;
      setSize({ width, tallest: Math.max(200, Math.min(520, (window.innerHeight - 332) * (width < NARROW ? 0.62 : 0.84))) });
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);

  const { rows, height } = shelvesOf(books, chosen, size.width, size.tallest, size.width < NARROW ? 190 : 250, labelOf);

  const walk = (event: KeyboardEvent) => {
    const at = books.findIndex(({ id }) => id === chosen);
    const next = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: books.length - 1 }[event.key];
    if (next === undefined || !books[next] || event.altKey || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    onChoose(books[next].id);
    view.current?.querySelectorAll<HTMLElement>('[data-book]')[next]?.focus();
  };

  let count = 0;
  const volume = ({ book, thick, left }: Place) => {
    const isChosen = book.id === chosen;
    const read = percentRead(progress[book.id]);
    const letters = Array.from(book.title).length;
    return (
      <li key={book.id} className={`${shadeClass} ${styles.place}`} data-chosen={isChosen} data-added={book.id === added} data-shade={shadeOf(book)}
        style={{ '--left': left, '--thick': thick, '--i': count++, '--read': read / 100 } as CSSProperties}>
        <div className={styles.arrival}>
          <div className={styles.volume}>
            <span className={styles.back} />
            <span className={styles.pages} />
            {read > 0 && <span className={styles.ribbon} />}
            <BookCover book={book} className={styles.cover} />
            <span className={styles.spine} aria-hidden="true">
              <span style={{ '--name': letters } as CSSProperties}>{book.title}</span>
            </span>
            <button type="button" className={styles.press} data-book={book.id} aria-pressed={isChosen} tabIndex={isChosen ? 0 : -1} disabled={leaving}
              aria-label={`${book.title}, ${translateKnown(intl, book.author)}`} onClick={() => (isChosen ? onOpen(book.id) : onChoose(book.id))} />
          </div>
        </div>
      </li>
    );
  };

  return (
    <div ref={view} className={styles.view} data-leaving={leaving} data-waiting={waiting} data-rows={rows.length}
      style={{ '--h': `${height.toFixed(1)}px`, '--cover': COVER } as CSSProperties} onKeyDown={walk}>
      {rows.map((row, index) => {
        const holds = row.places.some(({ book }) => book.id === chosen);
        return (
          <React.Fragment key={index}>
            <div className={styles.row}>
              <span className={styles.top} />
              <ul aria-label={intl.formatMessage({ id: 'shelf.books', defaultMessage: 'Books on the shelf' })}>{row.places.map(volume)}</ul>
              <div className={styles.edge} aria-hidden="true">
                {row.labels.map(({ text, left }) => <span key={text} style={{ '--left': left } as CSSProperties}>{text}</span>)}
              </div>
            </div>
            {holds && children}
          </React.Fragment>
        );
      })}
    </div>
  );
}

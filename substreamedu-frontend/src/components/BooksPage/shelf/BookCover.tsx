import React, { CSSProperties } from 'react';
import { useIntl } from 'react-intl';
import { translateKnown } from '../../../locales/knownMessages';
import type { Book } from '../types/book.types';
import { BookArt } from './BookArt';
import { coverLetters, shadeOf } from './shelf.logic';
import styles from './BookCover.module.css';

/** The colors of a book for everything that is made of it. */
export const shadeClass = styles.shade;

/** The front of a book: the same on the shelf and in the reader. */
export function BookCover({ book, className = '' }: { book: Book; className?: string }) {
  const intl = useIntl();
  return (
    <span className={`${styles.shade} ${styles.cover} ${className}`} data-shade={shadeOf(book)} aria-hidden="true">
      <BookArt id={book.id} />
      <span className={styles.title} lang={book.isCustom ? undefined : 'en'} style={{ '--letters': coverLetters(book.title).toFixed(4) } as CSSProperties}>{book.title}</span>
      <span className={styles.author}>{translateKnown(intl, book.author)}</span>
    </span>
  );
}

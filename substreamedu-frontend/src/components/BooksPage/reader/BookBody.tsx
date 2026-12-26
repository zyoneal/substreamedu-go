import React, { CSSProperties } from 'react';
import type { PageFlipState } from '../../ui/PageFlip';
import type { Chapter } from '../types/book.types';
import { MOST_TABS } from './reader.logic';
import styles from './BookBody.module.css';

interface Props extends PageFlipState {
  chapters: readonly Chapter[];
  active: number;
  onChapter: (index: number) => void;
}

/** The boards and the two piles of pages: what has been read lies on the left, what is left lies on the right (Spec 214). */
export function BookBody({ left, right, turned, single, chapters, active, onChapter }: Props) {
  const tabs = !single && chapters.length > 1 && chapters.length <= MOST_TABS;
  return (
    <div className={styles.body} data-left={left} data-right={right} data-single={single} style={{ '--read': turned.toFixed(3) } as CSSProperties}>
      {tabs && chapters.map((chapter, index) => {
        // A mark goes to the other side together with the pages of its chapter.
        const passed = right ? left && index <= active : true;
        return (
          <button key={chapter.id} type="button" className={styles.tab} data-side={passed ? 'left' : 'right'} data-active={index === active}
            style={{ '--i': index, '--n': chapters.length } as CSSProperties} aria-label={chapter.title} data-tip={chapter.title}
            onPointerDown={event => event.stopPropagation()} onClick={() => onChapter(index)}>{index + 1}</button>
        );
      })}
      <span className={styles.board} />
      <span className={styles.pile} data-side="left" />
      <span className={styles.pile} data-side="right" />
    </div>
  );
}

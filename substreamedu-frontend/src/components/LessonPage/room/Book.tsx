import React, { ButtonHTMLAttributes, CSSProperties, ReactNode, useLayoutEffect, useRef, useState } from 'react';
import { lying, spineSize } from './lessonRoom.logic';
import styles from './Book.module.css';

interface Props {
  title: string;
  /** On the right of the spine: a level or a number. */
  note?: ReactNode;
  thick: number;
  index?: number;
  /** How much of the spine is painted, from 0 to 1. */
  fill?: number;
  /** Painted whole. */
  marked?: boolean;
  /** Pulled out of the pile, but still lying. */
  out?: boolean;
  /** Standing with its cover to the reader. */
  open?: boolean;
  /** What is on the cover. */
  children?: ReactNode;
  /** With it the spine is a button. */
  press?: ButtonHTMLAttributes<HTMLButtonElement> & { readonly role?: string };
}

/** A lesson, or a part of one, as a solid book: it lies with its spine to the reader and stands up to show its cover (Spec 209). */
export function Book({ title, note, thick, index = 0, fill = 0, marked, out, open = false, children, press }: Props) {
  const cover = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState(0);
  // The cover is drawn from the first opening on, so it is still there while the book lies down again.
  const [seen, setSeen] = useState(open);
  if (open && !seen) setSeen(true);

  useLayoutEffect(() => {
    const element = cover.current;
    if (!element || !seen) return undefined;
    const measure = () => setHeight(element.offsetHeight);
    measure();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [seen]);

  const { lines, short, one, two } = spineSize(title);
  const { length, shift } = lying(index);
  const text = <>
    <span className={styles.paint} />
    <span className={styles.title} data-lines={lines} data-short={short}>{title}</span>
    {note !== undefined && <span className={styles.note}>{note}</span>}
  </>;
  return (
    <div className={styles.slot} data-open={open} data-out={out} data-marked={marked} style={{
      '--h': `${thick}px`, '--i': index, '--late': Math.min(index, 7), '--long': length / 100, '--shift': shift / 100, '--one': one.toFixed(4), '--two': two.toFixed(4), '--fill': fill,
      ...(height > 0 && { '--cover': `${height}px` }),
    } as CSSProperties}>
      <div className={styles.space}>
        <div className={styles.book}>
          <span className={styles.shadow} />
          <span className={styles.end} />
          <span className={styles.back} />
          {press
            ? <button type="button" {...press} className={styles.spine} tabIndex={open ? -1 : press.tabIndex}>{text}</button>
            : <div className={styles.spine}>{text}</div>}
          <div ref={cover} className={styles.cover}>{seen && children && <div className={styles.coverText}>{children}</div>}</div>
        </div>
      </div>
    </div>
  );
}

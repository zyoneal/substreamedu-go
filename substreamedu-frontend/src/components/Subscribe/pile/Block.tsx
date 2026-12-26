import React, { CSSProperties, ReactNode } from 'react';
import styles from './Pile.module.css';

export type Shade = 'front' | 'side' | 'top';

interface Props {
  shade: Shade;
  /** Sizes and place of the block: --x, --y, --z, --w, --h, --d. */
  place: Record<`--${string}`, string | number>;
  className?: string;
  children?: ReactNode;
}

/** A solid block: its front, its left side and its top are all that can be seen. */
export function Block({ shade, place, className = '', children }: Props) {
  return (
    <div className={`${styles.block} ${className}`} data-shade={shade} style={place as CSSProperties}>
      <span className={styles.lid} />
      <span className={styles.wall} />
      <div className={styles.face}>{children}</div>
    </div>
  );
}

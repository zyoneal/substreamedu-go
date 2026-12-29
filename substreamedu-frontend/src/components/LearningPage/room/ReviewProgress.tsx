import React from 'react';
import { useIntl } from 'react-intl';
import styles from '../Flashcards.module.css';

interface Props {
  count: number;
  total: number;
  children?: React.ReactNode;
}

export function ReviewProgress({ count, total, children }: Props) {
  const intl = useIntl();
  const label = intl.formatMessage({ id: 'guestPractice.recalled', defaultMessage: '{count} / {total} recalled' }, { count, total });
  return (
    <div className={styles.progress} data-guest={Boolean(children)}>
      {children}
      <div className={styles.progressTrack} role="progressbar"
        aria-label={intl.formatMessage({ id: 'flashcards.progressLabel', defaultMessage: 'Session progress' })}
        aria-valuemin={0} aria-valuemax={total} aria-valuenow={count} aria-valuetext={label}>
        {total <= 20
          ? Array.from({ length: total }, (_, i) => <span key={i} data-done={i < count} />)
          : <span><span className={styles.progressFill} style={{ width: `${Math.min(100, count * 100 / total)}%` }} /></span>}
      </div>
      <span className={styles.count}>{label}</span>
    </div>
  );
}

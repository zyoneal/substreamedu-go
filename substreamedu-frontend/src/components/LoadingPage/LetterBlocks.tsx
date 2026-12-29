import React from 'react';
import styles from './LetterBlocks.module.css';

const SHOW_AFTER_MS = 180;

/** A, B, C turn into the three dots of an ellipsis, then land on their letters again. */
export function LetterBlocks({ small = false, startedAt }: { small?: boolean; startedAt?: number }) {
  const [start] = React.useState(() => startedAt ?? performance.now());
  const [elapsed, setElapsed] = React.useState(() => performance.now() - start);
  React.useEffect(() => {
    if (elapsed >= SHOW_AFTER_MS) return;
    const timer = window.setTimeout(() => setElapsed(performance.now() - start), SHOW_AFTER_MS - elapsed);
    return () => window.clearTimeout(timer);
  }, [elapsed, start]);

  // A fast visit skips the artwork even with all CSS animations disabled.
  if (elapsed < SHOW_AFTER_MS) return null;
  return (
    <span className={styles.blocks} aria-hidden="true" data-small={small} style={{ '--elapsed': `${elapsed}ms` } as React.CSSProperties}>
      {['A', 'B', 'C'].map(letter => (
        <span className={styles.slot} key={letter}>
          <span className={styles.block}>
            <span>{letter}</span><span /><span>{letter}</span><span /><span /><span />
          </span>
        </span>
      ))}
    </span>
  );
}

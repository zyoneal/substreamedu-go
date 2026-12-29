import React from 'react';
import { useIntl } from 'react-intl';
import styles from '../Flashcards.module.css';

export function ReviewHint({ pending = false }: { pending?: boolean }) {
  const intl = useIntl();
  const [waiting, setWaiting] = React.useState(false);
  React.useEffect(() => {
    if (!pending) { setWaiting(false); return; }
    const timer = window.setTimeout(() => setWaiting(true), 500);
    return () => window.clearTimeout(timer);
  }, [pending]);
  if (pending && waiting) {
    return <p className={styles.hint} role="status">{intl.formatMessage({ id: 'review.sync.sending', defaultMessage: 'Saving your answer…' })}</p>;
  }
  return (
    <p className={styles.hint}>
      <span className={styles.swipeInstructionDesktop}>
        {intl.formatMessage({ id: 'flashcards.dragInstruction' })}
      </span>
      <span className={styles.swipeInstructionMobile}>
        {intl.formatMessage({ id: 'flashcards.swipeInstruction' })}
      </span>
    </p>
  );
}

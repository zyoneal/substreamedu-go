import React, { createContext, startTransition, useContext, useLayoutEffect, useState } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import { useIntl } from 'react-intl';
import styles from './PageHold.module.css';

const WaitingContext = createContext(false);

/**
 * Keeps the current page on screen until the code of the next one has arrived: no empty screen in between.
 * A change inside the same page (query, hash, state) shows at once, because pages compare it with their own state.
 */
export function PageHold({ children }: { children: React.ReactNode }) {
  const wanted = useLocation();
  const [held, setHeld] = useState(wanted);
  const waiting = wanted.pathname !== held.pathname;

  useLayoutEffect(() => {
    if (wanted !== held) startTransition(() => setHeld(wanted));
  }, [wanted, held]);

  return (
    <WaitingContext.Provider value={waiting}>
      {/* Everything inside, the header included, reads this location. */}
      <Routes location={waiting ? held : wanted}>
        <Route path="*" element={children} />
      </Routes>
    </WaitingContext.Provider>
  );
}

/** A slow network needs an answer to the click. A quick one never shows it, see the delay in the styles. */
export function PageProgress() {
  const intl = useIntl();
  if (!useContext(WaitingContext)) return null;
  return (
    <div className={styles.progress} data-page-progress role="status"
      aria-label={intl.formatMessage({ id: 'common.loadingLabel', defaultMessage: 'Loading' })} />
  );
}

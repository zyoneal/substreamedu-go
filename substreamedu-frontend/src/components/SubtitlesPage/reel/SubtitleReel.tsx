import React, { CSSProperties, KeyboardEvent, ReactNode, useRef } from 'react';
import { useIntl } from 'react-intl';
import { END_SHAPE, sidesOf, STEP } from './reel.logic';
import styles from './SubtitleReel.module.css';

interface Props {
  names: readonly string[];
  chosen: number;
  onChoose: (at: number) => void;
  /** The side in front is pressed once more. */
  onOpen: () => void;
  /** Files are being read or sent: the drum turns by itself. */
  busy: boolean;
  /** A file is held over the page. */
  waiting: boolean;
  /** The drum rolls to the visitor. */
  leaving: boolean;
  /** Stands on the side in front while there are no files. */
  blank?: ReactNode;
  /** Stands under the drum. */
  children?: ReactNode;
}

/** Files as the sides of a solid drum: the chosen one stands in front (Spec 214). */
export function SubtitleReel({ names, chosen, onChoose, onOpen, busy, waiting, leaving, blank, children }: Props) {
  const intl = useIntl();
  const view = useRef<HTMLDivElement>(null);

  const walk = (event: KeyboardEvent) => {
    const next = { ArrowDown: chosen + 1, ArrowUp: chosen - 1, Home: 0, End: names.length - 1 }[event.key];
    if (next === undefined || !names[next] || event.altKey || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    onChoose(next);
    view.current?.querySelector<HTMLElement>(`[data-side="${next % 10}"]`)?.focus({ preventScroll: true });
  };

  return (
    <div ref={view} className={styles.view} data-busy={busy} data-waiting={waiting} data-leaving={leaving}>
      <div className={styles.stage} onKeyDown={walk}>
        <div className={styles.place}>
          <ul className={styles.drum} style={{ '--turn': `${chosen * STEP}deg`, '--end': END_SHAPE } as CSSProperties}
            aria-label={intl.formatMessage({ id: 'reel.files', defaultMessage: 'Subtitle files' })}>
            {sidesOf(names, chosen).map((at, side) => {
              const front = side === chosen % 10;
              return (
                <li key={side} className={styles.side} data-front={front} style={{ '--angle': `${-side * STEP}deg` } as CSSProperties} aria-hidden={at === null && !front ? true : undefined}>
                  {at !== null ? (
                    <button type="button" data-side={side} aria-label={names[at]} aria-pressed={front} tabIndex={front ? 0 : -1} disabled={busy || leaving}
                      style={{ '--name': names[at].length } as CSSProperties} onClick={() => (front ? onOpen() : onChoose(at))}>
                      <span>{names[at].match(/[^._-]+[._-]*|[._-]+/g)?.map((part, index) => <React.Fragment key={index}>{part}<wbr /></React.Fragment>)}</span>
                    </button>
                  ) : front && blank}
                </li>
              );
            })}
            <li className={styles.end} aria-hidden="true" />
          </ul>
        </div>
      </div>
      {children}
    </div>
  );
}

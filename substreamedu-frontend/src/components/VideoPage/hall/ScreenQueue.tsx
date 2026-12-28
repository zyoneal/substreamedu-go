import React, { PointerEvent, useEffect, useRef, useState } from 'react';
import { useIntl } from 'react-intl';
import { Play } from 'lucide-react';
import { HallScreen, linePair, posterSize } from './hall.logic';
import { SubtitleBar } from './SubtitleBar';
import styles from './VideoHall.module.css';

/** Screens that can be seen behind the first one. */
const DEPTH = 3;
const SWIPE = 45;
/** YouTube answers with a tiny grey picture when it has no large one. */
const MISSING_WIDTH = 120;

function Picture({ sources }: { sources: readonly string[] }) {
  const [index, setIndex] = useState(0);
  const next = () => setIndex(index + 1);
  if (!sources[index]) return null;
  return (
    <img
      key={sources[index]}
      src={sources[index]}
      alt=""
      draggable={false}
      onError={next}
      onLoad={event => { if (event.currentTarget.naturalWidth <= MISSING_WIDTH) next(); else event.currentTarget.dataset.ready = 'true'; }}
    />
  );
}

export const leanTo = (event: PointerEvent<HTMLElement>) => {
  if (event.pointerType === 'mouse') event.currentTarget.style.setProperty('--lean', (event.clientX / window.innerWidth * 2 - 1).toFixed(2));
};

interface Props {
  screens: readonly HallScreen[];
  current: number;
  onSelect: (index: number) => void;
  /** Gets the screen, so that the visitor can fly into it. */
  onPlay: (screen: HallScreen, element: HTMLElement) => void;
}

/** Every video is a solid screen; the chosen one stands first, the ones before it have fallen forward (Spec 201). */
export function ScreenQueue({ screens, current, onSelect, onPlay }: Props) {
  const intl = useIntl();
  const start = useRef<number | null>(null);
  const swiped = useRef(false);
  const queue = useRef<HTMLUListElement>(null);
  const front = screens[current];

  // The keyboard focus goes with the chosen screen: the one that had it has fallen.
  useEffect(() => {
    const list = queue.current;
    if (list?.contains(document.activeElement)) list.querySelector<HTMLElement>('[data-place="front"] button')?.focus({ preventScroll: true });
  }, [front?.id]);

  const release = (event: PointerEvent) => {
    if (start.current === null) return;
    const way = event.clientX - start.current;
    start.current = null;
    swiped.current = Math.abs(way) > SWIPE;
    if (swiped.current) onSelect(current + (way < 0 ? 1 : -1));
  };

  return (
    <div
      className={styles.stage}
      onPointerMove={leanTo}
      onPointerDown={event => { swiped.current = false; if (event.pointerType !== 'mouse') start.current = event.clientX; }}
      onPointerUp={release}
      onPointerCancel={() => { start.current = null; }}
    >
      <ul ref={queue} className={styles.queue} aria-label={intl.formatMessage({ id: 'hall.queue', defaultMessage: 'Videos to choose from' })}>
        {screens.map((screen, index) => {
          const place = index - current;
          const title = screen.title || intl.formatMessage({ id: 'hall.yourVideo', defaultMessage: 'Your video' });
          return (
            <li
              key={screen.id}
              className={styles.screen}
              aria-hidden={place < 0 || place > DEPTH || undefined}
              data-place={place < 0 ? 'fallen' : place > DEPTH ? 'far' : place ? 'behind' : 'front'}
              style={{ '--d': Math.min(DEPTH + 1, Math.max(0, place)) } as React.CSSProperties}
            >
              <span className={styles.shadow} />
              <span className={styles.top} />
              <span className={styles.edge} />
              <button
                type="button"
                className={styles.face}
                tabIndex={place ? -1 : 0}
                data-position={index + 1}
                aria-label={place
                  ? intl.formatMessage({ id: 'hall.bring', defaultMessage: 'Bring forward: {title}' }, { title })
                  : intl.formatMessage({ id: 'video.playItem', defaultMessage: 'Play {title}' }, { title })}
                onClick={event => {
                  if (swiped.current && event.detail > 0) { swiped.current = false; return; }
                  if (place) onSelect(index); else onPlay(screen, event.currentTarget);
                }}
              >
                <span className={styles.poster} aria-hidden="true" style={{ fontSize: `calc(var(--w) * ${posterSize(title).toFixed(4)})` }}>{title}</span>
                <Picture key={screen.pictures[0]} sources={screen.pictures} />
                {!place && <span className={styles.play}><Play aria-hidden="true" fill="currentColor" strokeWidth={0} /></span>}
              </button>
            </li>
          );
        })}
      </ul>
      {front?.pick && (
        <SubtitleBar
          key={front.id}
          sides={linePair(front.pick, intl)}
          bothEnglish={intl.locale.startsWith('en')}
          label={intl.formatMessage({ id: 'hall.roll', defaultMessage: 'Turn the subtitle to its translation' })}
        />
      )}
    </div>
  );
}

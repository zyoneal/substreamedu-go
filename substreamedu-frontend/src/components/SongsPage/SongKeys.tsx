import React, { CSSProperties, KeyboardEvent, PointerEvent, useEffect, useRef, useState } from 'react';
import { useIntl } from 'react-intl';
import { translateKnown } from '../../locales/knownMessages';
import { heightsOf, liftAt, SongKey, SongSet } from './songs.logic';
import styles from './Songs.module.css';

/** The old keys go down before the new ones come up. */
const SINK_MS = 360;

interface Props {
  songs: SongSet;
  searching: boolean;
  /** The pressed key flies up while the others go down. */
  leaving: string | null;
  still: boolean;
  onChoose: (key: SongKey) => void;
}

/** Songs as a solid equalizer: every key is a song, and the keys rise like a wave under the hand (Spec 203). */
export function SongKeys({ songs, searching, leaving, still, onChoose }: Props) {
  const intl = useIntl();
  const [shown, setShown] = useState(songs);
  const [active, setActive] = useState(0);
  const list = useRef<HTMLUListElement>(null);
  const changing = shown.id !== songs.id;

  useEffect(() => {
    if (!changing) return;
    const timer = window.setTimeout(() => { setShown(songs); setActive(0); }, still ? 0 : SINK_MS);
    return () => window.clearTimeout(timer);
  }, [changing, songs, still]);

  const keysOf = () => Array.from(list.current?.children ?? []) as HTMLElement[];
  const wave = (at: number | null) => {
    keysOf().forEach((key, index) => key.style.setProperty('--lift', at === null ? '0' : liftAt(index, at).toFixed(3)));
  };
  const follow = (event: PointerEvent<HTMLElement>) => {
    if (event.pointerType !== 'mouse' || !list.current) return;
    const { left, width } = list.current.getBoundingClientRect();
    if (width) wave((event.clientX - left) / width * shown.keys.length - 0.5);
    event.currentTarget.style.setProperty('--lean', (event.clientX / window.innerWidth * 2 - 1).toFixed(2));
  };
  const walk = (event: KeyboardEvent) => {
    const last = shown.keys.length - 1;
    const next = { ArrowRight: active + 1, ArrowDown: active + 1, ArrowLeft: active - 1, ArrowUp: active - 1, Home: 0, End: last }[event.key];
    if (next === undefined || event.altKey || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    keysOf()[Math.min(last, Math.max(0, next))]?.querySelector('button')?.focus();
  };

  const heights = heightsOf(shown);
  const state = leaving ? 'leaving' : searching ? 'searching' : changing ? 'sinking' : 'standing';
  return (
    <div className={styles.stage} data-leaving={Boolean(leaving)} onPointerMove={follow} onPointerLeave={() => wave(null)}>
      <ul
        key={shown.id}
        ref={list}
        className={styles.keys}
        data-state={state}
        data-found={shown.found}
        style={{ '--n': shown.keys.length } as CSSProperties}
        aria-label={intl.formatMessage({ id: 'keys.list', defaultMessage: 'Songs to choose from' })}
        aria-busy={searching}
        onKeyDown={walk}
      >
        {shown.keys.map((key, index) => {
          const artist = translateKnown(intl, key.artist);
          return (
            <li
              key={key.id}
              className={styles.slot}
              style={{ '--i': index, '--h': heights[index].toFixed(3), '--title': Array.from(key.title).length, '--artist': Array.from(artist).length } as CSSProperties}
            >
              <div className={styles.key} data-chosen={leaving === key.id}>
                <span className={styles.lid} />
                <span className={styles.left} />
                <span className={styles.right} />
                <button
                  type="button"
                  className={styles.face}
                  tabIndex={index === active ? 0 : -1}
                  disabled={state !== 'standing'}
                  aria-label={intl.formatMessage({ id: 'songs.play', defaultMessage: 'Play {title} by {artist}' }, { title: key.title, artist })}
                  onFocus={event => {
                    setActive(index);
                    if (event.currentTarget.matches(':focus-visible')) wave(index);
                  }}
                  onBlur={() => wave(null)}
                  onClick={() => onChoose(key)}
                >
                  {shown.found && <span className={styles.picture}>{key.picture && <img src={key.picture} alt="" draggable={false} />}</span>}
                  <span className={styles.name}>
                    <span className={styles.title} lang="en">{key.title}</span>
                    <span className={styles.artist}>{artist}</span>
                  </span>
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

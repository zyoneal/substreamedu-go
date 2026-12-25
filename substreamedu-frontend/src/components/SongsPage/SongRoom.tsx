import React, { ReactNode } from 'react';
import { useIntl } from 'react-intl';
import { ArrowLeft, ListMusic } from 'lucide-react';
import { translateKnown } from '../../locales/knownMessages';
import styles from './Songs.module.css';

export interface Track {
  /** Empty until the video is found. */
  readonly id: string;
  readonly name: string;
  readonly artist: string;
}

interface Props {
  track: Track;
  onBack: () => void;
  /** Given when the search has found this song more than once. */
  onVersions?: () => void;
  children: ReactNode;
}

/** The chosen song: its video stands beside the words and stays there while they are read (Spec 203). */
export function SongRoom({ track, onBack, onVersions, children }: Props) {
  const intl = useIntl();
  return (
    <section className={styles.room} aria-labelledby="song-title">
      <div className={styles.side}>
        <div className={styles.screenBox}>
          <span className={styles.screenLid} />
          <span className={styles.screenEdge} />
          <div className={styles.screen}>
            {track.id && (
              // The visitor has just pressed the song, so it starts by itself.
              <iframe
                src={`https://www.youtube.com/embed/${track.id}?autoplay=1&playsinline=1&rel=0`}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                title={intl.formatMessage({ id: 'songs.playerTitle', defaultMessage: 'YouTube player for {name}' }, { name: track.name })}
              />
            )}
          </div>
        </div>
        <div className={styles.about}>
          <h1 id="song-title" lang="en" data-long={track.name.length > 26}>{track.name}</h1>
          <p>{translateKnown(intl, track.artist)}</p>
          <div className={styles.links}>
            <button type="button" className={styles.textButton} onClick={onBack}>
              <ArrowLeft size={20} aria-hidden="true" />{intl.formatMessage({ id: 'keys.another', defaultMessage: 'Another song' })}
            </button>
            {onVersions && (
              <button type="button" className={styles.textButton} onClick={onVersions}>
                <ListMusic size={20} aria-hidden="true" />{intl.formatMessage({ id: 'keys.versions', defaultMessage: 'Other versions' })}
              </button>
            )}
          </div>
        </div>
      </div>
      <div className={styles.words}>{children}</div>
    </section>
  );
}

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useIntl } from 'react-intl';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Download, Shuffle } from 'lucide-react';

import { useSourceTitle } from '../../hooks/useSourceTitle';
import { useTTS } from '../../hooks/useTTS';
import { translateSource } from '../../locales/knownMessages';
import { getSourceType } from '../DictionaryPage/utils/dictionaryUtils';
import { usePixzenTheme } from '../HomePage/pixzen/usePixzenTheme';
import type { RoomColor } from '../LearningPage/room/room.logic';
import { useRoomHeader } from '../LearningPage/room/useRoomHeader';
import { useDictionaryItemsSession } from './useDictionaryItemsSession';
import { WordDetails } from './WordDetails';
import { WordWall } from './WordWall';
import styles from './DictionaryItemsPage.module.css';

/** The room a collection has on /dictionary. */
const ROOMS: Readonly<Record<ReturnType<typeof getSourceType>, RoomColor>> = {
  youtube: 'video', movies: 'film', songs: 'song', groups: 'book', text: 'memory', other: 'memory',
};

const LONG_TITLE = 22;

const DictionaryItemsPage: React.FC = () => {
  usePixzenTheme();
  const intl = useIntl();
  const { resourceName = '' } = useParams<{ resourceName: string }>();
  const room = ROOMS[getSourceType(resourceName)];
  useRoomHeader(room);
  const title = translateSource(intl, useSourceTitle(resourceName)).replace(/_/g, ' ').replace(/\.(srt|vtt)$/i, '');
  const { play, playingItemId } = useTTS();
  const session = useDictionaryItemsSession(resourceName);
  const { items, total, status, error, moreFailed, hasMore, isShuffled, isShuffling, isExporting, loadMore, deleteItem } = session;

  const [side, setSide] = useState<0 | 1>(0);
  const [picked, setPicked] = useState<number | null>(null);
  useEffect(() => { setPicked(null); setSide(0); window.scrollTo?.(0, 0); }, [resourceName]);

  const index = picked === null ? -1 : items.findIndex(({ id }) => id === picked);
  const word = items[index];
  const move = useCallback((step: 1 | -1) => {
    if (!items.length) return;
    const next = index < 0 ? (step > 0 ? 0 : items.length - 1) : index + step;
    if (next >= items.length && hasMore) { loadMore(); return; }
    setPicked(items[(next + items.length) % items.length].id);
  }, [items, index, hasMore, loadMore]);

  const keys = useRef(move);
  keys.current = move;
  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.defaultPrevented) return;
      if ((event.target as Element | null)?.closest?.('input, textarea, select, [role="dialog"], [role="menu"]')) return;
      if (event.key === 'ArrowRight') keys.current(1);
      else if (event.key === 'ArrowLeft') keys.current(-1);
      else if (event.key === 'Escape') setPicked(null);
    };
    window.addEventListener('keydown', press);
    return () => window.removeEventListener('keydown', press);
  }, []);

  const nearEnd = useCallback(() => { if (!moreFailed) loadMore(); }, [moreFailed, loadMore]);
  const remove = async () => {
    if (!word || !window.confirm(intl.formatMessage({ id: 'dictionary.confirmDeleteWord', defaultMessage: 'Delete this word and its learning progress?' }))) return;
    if (await deleteItem(word)) setPicked(current => (current === word.id ? null : current));
  };
  const shuffle = () => { setPicked(null); session.toggleShuffle(); };

  const errorText = error && {
    shuffle: intl.formatMessage({ id: 'wall.shuffleFailed', defaultMessage: 'Could not load all words to shuffle them' }),
    export: intl.formatMessage({ id: 'wall.exportFailed', defaultMessage: 'Could not export the collection' }),
    delete: intl.formatMessage({ id: 'wall.deleteFailed', defaultMessage: 'Could not delete the word' }),
  }[error];
  const retryLabel = intl.formatMessage({ id: 'dictionary.retry', defaultMessage: 'Retry' });
  const empty = status === 'ready' && !items.length;

  return (
    <section className={styles.page} data-room={room} data-open={Boolean(word)} aria-labelledby="collection-title">
      <div className={styles.panel}>
        <Link to="/dictionary" className={styles.textButton}>
          <ArrowLeft size={20} aria-hidden="true" />
          {intl.formatMessage({ id: 'wall.back', defaultMessage: 'To the dictionary' })}
        </Link>
        <h1 id="collection-title" title={title} data-long={title.length > LONG_TITLE}>{title}</h1>
        <p className={styles.count} aria-live="polite">
          {status === 'loading' ? intl.formatMessage({ id: 'wall.loading', defaultMessage: 'Loading the words…' })
            : status === 'ready' && intl.formatMessage({ id: 'common.wordCount', defaultMessage: '{count, plural, one {# word} other {# words}}' }, { count: total })}
        </p>

        {status === 'error' && (
          <div role="alert" className={styles.message}>
            <p>{intl.formatMessage({ id: 'city.failed', defaultMessage: 'Could not load your words' })}</p>
            <button type="button" className={styles.lineButton} onClick={session.reload}>{retryLabel}</button>
          </div>
        )}
        {empty && (
          <div className={styles.message}>
            <p>{intl.formatMessage({ id: 'wall.empty', defaultMessage: 'There are no words in this collection.' })}</p>
            <Link to="/dictionary" className={styles.boxButton}>
              {intl.formatMessage({ id: 'wall.back', defaultMessage: 'To the dictionary' })}<ArrowRight size={22} aria-hidden="true" />
            </Link>
          </div>
        )}
        {errorText && <p role="alert" className={styles.alert}>{errorText}</p>}

        {items.length > 0 && (
          <div className={styles.intro}>
            <p className={styles.about}>
              {intl.formatMessage({ id: 'wall.about', defaultMessage: 'Recall the meaning and press a word to check. The better you know it, the further it stands out.' })}
            </p>
            <Link to={`/learning?resource=${encodeURIComponent(resourceName)}`} className={styles.boxButton}>
              {intl.formatMessage({ id: 'wall.practice', defaultMessage: 'Practice these words' })}<ArrowRight size={22} aria-hidden="true" />
            </Link>
            <div className={styles.actions}>
              <button type="button" className={styles.textButton} onClick={shuffle} disabled={isShuffling}>
                <Shuffle size={18} aria-hidden="true" />
                {isShuffling ? intl.formatMessage({ id: 'wall.shuffling', defaultMessage: 'Shuffling…' })
                  : isShuffled ? intl.formatMessage({ id: 'wall.unshuffle', defaultMessage: 'Restore the order' })
                  : intl.formatMessage({ id: 'wall.shuffle', defaultMessage: 'Shuffle' })}
              </button>
              <button type="button" className={styles.textButton} onClick={session.exportAnki} disabled={isExporting}>
                <Download size={18} aria-hidden="true" />
                {isExporting ? intl.formatMessage({ id: 'dictionary.exporting', defaultMessage: 'Exporting...' })
                  : intl.formatMessage({ id: 'dictionary.exportAnki', defaultMessage: 'Export Anki' })}
              </button>
            </div>
          </div>
        )}
        {word && (
          <WordDetails
            item={word}
            position={index + 1}
            total={total}
            playing={playingItemId === word.id}
            onListen={() => play(word.highlightedText, word.id)}
            onStep={move}
            onDelete={remove}
            onClose={() => setPicked(null)}
          />
        )}
      </div>

      <div className={styles.view}>
        {items.length > 0 && <>
          {/* A new order is a new wall: its bars come in again. */}
          <WordWall key={`${resourceName}-${isShuffled}`} items={items} total={total} levels={session.levels} side={side} picked={picked} onPick={setPicked} onNearEnd={nearEnd} />
          <div className={styles.turn}>
            {moreFailed && (
              <div role="alert" className={styles.alert}>
                {intl.formatMessage({ id: 'wall.moreFailed', defaultMessage: 'Could not load more words' })}
                <button type="button" className={styles.textButton} onClick={loadMore}>{retryLabel}</button>
              </div>
            )}
            <button type="button" className={styles.lineButton} onClick={() => { setPicked(null); setSide(side ? 0 : 1); }}>
              {side ? intl.formatMessage({ id: 'city.showEnglish', defaultMessage: 'Turn to English' })
                : intl.formatMessage({ id: 'city.showMeanings', defaultMessage: 'Turn to the translations' })}
            </button>
          </div>
        </>}
      </div>
    </section>
  );
};

export default DictionaryItemsPage;

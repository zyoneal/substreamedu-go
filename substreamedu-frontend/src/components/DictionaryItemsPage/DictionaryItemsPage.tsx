import React, { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import { useIntl } from 'react-intl';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, ArrowUp, Download, Rotate3D, Shuffle } from 'lucide-react';

import { useSourceTitle } from '../../hooks/useSourceTitle';
import { useTTS } from '../../hooks/useTTS';
import { translateSource } from '../../locales/knownMessages';
import { getSourceType } from '../DictionaryPage/utils/dictionaryUtils';
import { usePixzenTheme } from '../HomePage/pixzen/usePixzenTheme';
import type { RoomColor } from '../LearningPage/room/room.logic';
import { useRoomHeader } from '../LearningPage/room/useRoomHeader';
import { DictionaryEditModal } from '../DictionaryPage/components/DictionaryEditModal';
import { Skeleton } from '../ui/Skeleton';
import { CollectionFilters } from './CollectionFilters';
import { useCollectionFilter } from './useCollectionFilter';
import { useWallSelection } from './useWallSelection';
import { useDictionaryItemsSession } from './useDictionaryItemsSession';
import { WordDetails } from './WordDetails';
import { WordWall } from './WordWall';
import styles from './DictionaryItemsPage.module.css';

/** The room a collection has on /dictionary. */
const ROOMS: Readonly<Record<ReturnType<typeof getSourceType>, RoomColor>> = {
  youtube: 'video', movies: 'film', songs: 'song', groups: 'book', text: 'memory', other: 'memory',
};

const LONG_TITLE = 30;

const DictionaryItemsPage: React.FC = () => {
  usePixzenTheme();
  const { resourceName = '' } = useParams<{ resourceName: string }>();
  return <Collection key={resourceName} resourceName={resourceName} />;
};

function Collection({ resourceName }: { resourceName: string }) {
  const intl = useIntl();
  const room = ROOMS[getSourceType(resourceName)];
  useRoomHeader(room);
  const title = translateSource(intl, useSourceTitle(resourceName)).replace(/_/g, ' ').replace(/\.(srt|vtt)$/i, '');
  const { play, playingItemId } = useTTS();
  const session = useDictionaryItemsSession(resourceName);
  const { items, total, status, error, moreFailed, hasMore, isShuffled, isShuffling, isExporting, loadMore, deleteItem } = session;

  const [showTop, setShowTop] = useState(false);
  useEffect(() => {
    const update = () => setShowTop(window.scrollY > window.innerHeight / 2);
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, []);

  const [side, setSide] = useState<0 | 1>(0);
  const [editing, setEditing] = useState(false);
  const filter = useCollectionFilter(session);
  const { filtered, visible } = filter;
  const { page, word, index, move, pick, close, pending } = useWallSelection(visible, hasMore && !filtered, moreFailed, loadMore, editing);
  const size = filtered ? visible.length : total;
  useLayoutEffect(() => { window.scrollTo(0, 0); }, []);

  const resetView = () => {
    pick(null);
    if (window.scrollY) window.scrollTo(0, 0);
  };
  const backToTop = () => {
    resetView();
    page.current?.querySelector('input')?.focus({ preventScroll: true });
  };
  const nearEnd = useCallback(() => { if (!moreFailed && !filtered) loadMore(); }, [moreFailed, filtered, loadMore]);
  const remove = async () => {
    if (!word || !window.confirm(intl.formatMessage({ id: 'dictionary.confirmDeleteWord', defaultMessage: 'Delete this word and its learning progress?' }))) return;
    await deleteItem(word);
  };
  const shuffle = () => { resetView(); session.toggleShuffle(); };

  const errorText = error && {
    shuffle: intl.formatMessage({ id: 'wall.shuffleFailed', defaultMessage: 'Could not load all words to shuffle them' }),
    export: intl.formatMessage({ id: 'wall.exportFailed', defaultMessage: 'Could not export the collection' }),
    delete: intl.formatMessage({ id: 'wall.deleteFailed', defaultMessage: 'Could not delete the word' }),
  }[error];
  const retryLabel = intl.formatMessage({ id: 'dictionary.retry', defaultMessage: 'Retry' });
  const empty = status === 'ready' && !items.length && !hasMore;
  const showFilters = total > 1 || filtered;
  const retry = (
    <div role="alert" className={styles.alert}>
      {intl.formatMessage({ id: 'wall.moreFailed', defaultMessage: 'Could not load more words' })}
      <button type="button" className={styles.textButton} onClick={loadMore}>{retryLabel}</button>
    </div>
  );

  return (
    <section ref={page} className={styles.page} data-standalone={empty || status === 'error'} data-room={room} data-open={Boolean(word)} aria-labelledby="collection-title">
      <div className={styles.panel}>
        <div className={styles.meta}>
          <Link to="/dictionary" className={styles.textButton}>
            <ArrowLeft size={20} aria-hidden="true" />
            {intl.formatMessage({ id: 'wall.back', defaultMessage: 'To the dictionary' })}
          </Link>
          <p className={styles.count} aria-live="polite">
            {status === 'loading' ? intl.formatMessage({ id: 'wall.loading', defaultMessage: 'Loading the words…' })
              : status === 'ready' && intl.formatMessage({ id: 'common.wordCount', defaultMessage: '{count, plural, one {# word} other {# words}}' }, { count: total })}
          </p>
        </div>
        <h1 id="collection-title" title={title} data-long={title.length > LONG_TITLE}>{title}</h1>

        {status === 'loading' && <Skeleton variant="card" className={styles.loading} />}
        {status === 'error' && (
          <div role="alert" className={styles.message}>
            <p>{intl.formatMessage({ id: 'city.failed', defaultMessage: 'Could not load your words' })}</p>
            <button type="button" className={styles.lineButton} onClick={session.reload}>{retryLabel}</button>
          </div>
        )}
        {empty && (
          <div className={styles.message}>
            <p>{intl.formatMessage({ id: 'wall.empty', defaultMessage: 'There are no words in this collection.' })}</p>
            <Link to="/videos" className={styles.boxButton}>
              {intl.formatMessage({ id: 'dictionary.exploreVideos', defaultMessage: 'Explore Videos' })}<ArrowRight size={22} aria-hidden="true" />
            </Link>
          </div>
        )}
        {errorText && !word && <p role="alert" className={styles.alert}>{errorText}</p>}

        {moreFailed && !visible.length && retry}
        {items.length > 0 && (
          <div className={styles.intro}>
            {showFilters && <CollectionFilters filter={filter} incomplete={hasMore} failed={moreFailed}
              showLevels={session.levels.size > 0} onChange={resetView}
              onOpen={() => { page.current?.querySelector<HTMLButtonElement>('li button')?.focus({ preventScroll: true }); pick(visible[0].id); }} />}
            <Link to={`/learning?resource=${encodeURIComponent(resourceName)}`} className={styles.boxButton}>
              {filtered ? intl.formatMessage({ id: 'wall.practiceAll', defaultMessage: 'Practice the whole collection' })
                : intl.formatMessage({ id: 'wall.practice', defaultMessage: 'Practice these words' })}
              <ArrowRight size={22} aria-hidden="true" />
            </Link>
            <div className={styles.actions}>
              {total > 1 && <button type="button" className={styles.textButton} onClick={shuffle} disabled={isShuffling}>
                <Shuffle size={18} aria-hidden="true" />
                {isShuffling ? intl.formatMessage({ id: 'wall.shuffling', defaultMessage: 'Shuffling…' })
                  : isShuffled ? intl.formatMessage({ id: 'wall.unshuffle', defaultMessage: 'Restore the order' })
                  : intl.formatMessage({ id: 'wall.shuffle', defaultMessage: 'Shuffle' })}
              </button>}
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
            total={size}
            pending={pending}
            alert={moreFailed ? retry : errorText && <p role="alert" className={styles.alert}>{errorText}</p>}
            onEdit={() => setEditing(true)}
            playing={playingItemId === word.id}
            onListen={() => play(word.highlightedText, word.id)}
            onStep={move}
            onDelete={remove}
            onClose={close}
          />
        )}
      </div>

      {word && editing && <DictionaryEditModal isOpen word={word} onClose={() => setEditing(false)}
        onSave={async draft => { await session.saveItem(draft); setEditing(false); }} />}

      {visible.length > 0 && (
        <div className={styles.view}>
          {/* A new order is a new wall: its bars come in again. */}
          <WordWall key={`${resourceName}-${isShuffled}`} items={visible} total={size} levels={session.levels} side={side} picked={word?.id ?? null} onPick={pick} onNearEnd={nearEnd} />
          <div className={styles.turn}>
            {moreFailed && !word && retry}
            {showTop && <button type="button" className={styles.iconButton} onClick={backToTop}
              aria-label={intl.formatMessage({ id: 'wall.top', defaultMessage: 'Back to top' })}>
              <ArrowUp size={22} aria-hidden="true" />
            </button>}
            <button type="button" className={styles.lineButton} onClick={() => { pick(null); setSide(side ? 0 : 1); }}>
              <Rotate3D size={20} aria-hidden="true" />
              {side ? intl.formatMessage({ id: 'city.showEnglish', defaultMessage: 'Turn to English' })
                : intl.formatMessage({ id: 'city.showMeanings', defaultMessage: 'Turn to the translations' })}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

export default DictionaryItemsPage;

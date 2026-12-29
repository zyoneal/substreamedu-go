import React, { useState } from 'react';
import { useIntl } from 'react-intl';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Clock, ExternalLink, Pencil, Trash2, Volume2, X } from 'lucide-react';
import { getHighlightedParts } from '../DictionaryPage/utils/dictionaryUtils';
import { buildVideoJumpUrl, formatTimestampSec } from '../../utils/videoTimestampUtils';
import { cleanTranscription, DictionaryItem } from './useDictionaryItemsSession';
import styles from './DictionaryItemsPage.module.css';

interface Props {
  item: DictionaryItem;
  position: number;
  total: number;
  playing: boolean;
  pending: boolean;
  alert: React.ReactNode;
  onEdit: () => void;
  onListen: () => void;
  onStep: (step: 1 | -1) => void;
  onDelete: () => Promise<void>;
  onClose: () => void;
}

/** Everything saved about the pressed word. */
export function WordDetails({ item, position, total, pending, alert, playing, onEdit, onListen, onStep, onDelete, onClose }: Props) {
  const intl = useIntl();
  const [deleting, setDeleting] = useState(false);
  const [brokenImage, setBrokenImage] = useState('');
  const { highlightedText: word, definition, translatedText: translation, context, note, imageUrl, timestampSec } = item;
  const transcription = cleanTranscription(item.transcription);
  const hasTime = timestampSec !== null && timestampSec !== undefined;
  const time = hasTime ? formatTimestampSec(timestampSec) : '';
  const jump = hasTime ? buildVideoJumpUrl(item.resourceName, item.sourceUrl, timestampSec) : null;
  const jumpLabel = intl.formatMessage({ id: 'common.jumpToVideo', defaultMessage: 'Jump to {time} in video' }, { time });

  const remove = async () => {
    setDeleting(true);
    await onDelete();
    setDeleting(false);
  };

  return (
    <section id="collection-word" className={styles.details} aria-label={word}>
      <div className={styles.detailsBar}>
        <button type="button" className={styles.iconButton} disabled={total < 2} onClick={() => onStep(-1)} aria-label={intl.formatMessage({ id: 'wall.previous', defaultMessage: 'Previous word' })}>
          <ArrowLeft size={22} aria-hidden="true" />
        </button>
        <span className={styles.position} aria-live="polite" aria-busy={pending}>{intl.formatNumber(position)} / {intl.formatNumber(total)}</span>
        <button type="button" className={styles.iconButton} disabled={total < 2} onClick={() => onStep(1)} aria-label={intl.formatMessage({ id: 'wall.next', defaultMessage: 'Next word' })}>
          <ArrowRight size={22} aria-hidden="true" />
        </button>
        <button type="button" className={`${styles.iconButton} ${styles.close}`} onClick={onClose} aria-label={intl.formatMessage({ id: 'wall.close', defaultMessage: 'Close the word' })}>
          <X size={22} aria-hidden="true" />
        </button>
      </div>

      {alert}
      <div className={styles.detailsBody} aria-live="polite" key={item.id} tabIndex={0} role="group" aria-label={word}>
        <div className={styles.wordLine}>
          <h2 lang="en">{word}</h2>
          <button type="button" className={styles.iconButton} data-playing={playing} onClick={onListen} aria-label={intl.formatMessage({ id: 'city.listen', defaultMessage: 'Listen' })}>
            <Volume2 size={24} aria-hidden="true" />
          </button>
          {transcription && <span className={styles.transcription}>[{transcription}]</span>}
        </div>
        {(translation || definition) && <p className={styles.meaning}>{translation || definition}</p>}
        {translation && definition && translation !== definition && <p>{definition}</p>}
        {context && context.trim().toLowerCase() !== word.trim().toLowerCase() && (
          <p className={styles.context} lang="en">{getHighlightedParts(context, word, styles.highlight)}</p>
        )}
        {note?.trim() && <p className={styles.note}>{note}</p>}
        {imageUrl?.trim() && brokenImage !== imageUrl && (
          <img src={imageUrl} alt="" className={styles.picture} onError={() => setBrokenImage(imageUrl)} />
        )}
      </div>

      <div className={styles.detailsLinks}>
        {jump ? (
          <Link to={jump} className={styles.textButton} aria-label={jumpLabel} data-tip={jumpLabel}><Clock size={18} aria-hidden="true" />{time}</Link>
        ) : hasTime && <span className={styles.time}><Clock size={18} aria-hidden="true" />{time}</span>}
        <a className={styles.textButton} href={`https://youglish.com/pronounce/${encodeURIComponent(word)}/english`} target="_blank" rel="noreferrer">
          <ExternalLink size={18} aria-hidden="true" />{intl.formatMessage({ id: 'wall.youglish', defaultMessage: 'Hear it in videos' })}
        </a>
        <button type="button" className={styles.iconButton} onClick={onEdit} disabled={deleting}
          data-tip={intl.formatMessage({ id: 'dictionary.editWord', defaultMessage: 'Edit word' })}
          aria-label={intl.formatMessage({ id: 'dictionary.editWord', defaultMessage: 'Edit word' })}>
          <Pencil size={19} aria-hidden="true" />
        </button>
        <button type="button" className={styles.iconButton} onClick={remove} disabled={deleting} aria-busy={deleting}
          data-tip={intl.formatMessage({ id: 'dictionary.deleteWord', defaultMessage: 'Delete word' })}
          aria-label={intl.formatMessage({ id: 'dictionary.deleteWord', defaultMessage: 'Delete word' })}>
          <Trash2 size={20} aria-hidden="true" />
        </button>
      </div>
    </section>
  );
}

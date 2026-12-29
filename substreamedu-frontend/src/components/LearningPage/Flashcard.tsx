import React from 'react';

import Volume2 from 'lucide-react/dist/esm/icons/volume-2';
import { useIntl } from 'react-intl';
import { PhraseExample } from './room/PhraseExample';
import styles from './room/Room.module.css';

interface FlashcardProps {
  word: string;
  transcription?: string;
  definition?: string;
  translatedText?: string;
  context?: string;
  note?: string;
  imageUrl?: string;
  revealLevel: 0 | 1 | 2 | 3;
  cardType?: number;
  isPlaying?: boolean;
  onPlayPronunciation: () => void;
  onWordClick: () => void;
}

const Flashcard: React.FC<FlashcardProps> = ({
  word,
  transcription,
  definition,
  translatedText,
  context,
  note,
  imageUrl,
  revealLevel,
  cardType = 0,
  isPlaying = false,
  onPlayPronunciation,
  onWordClick,
}) => {
  const intl = useIntl();
  const [imageFailed, setImageFailed] = React.useState(false);

  React.useEffect(() => {
    setImageFailed(false);
  }, [imageUrl]);

  const cleanTranscription = transcription
    ? transcription.replace(/^[/[\s]+|[/\]\s]+$/g, '').trim()
    : null;

  const isProduction = cardType === 1;
  const isRevealed = revealLevel >= 1;

  const renderWord = () => (
    <>
      <div className={styles.head}>
        <h1 className={styles.word} data-long={word.length > 26}>
          <button type="button" onClick={onWordClick}>{word}</button>
        </h1>
        {word.trim() && (
          <button
            type="button"
            onClick={onPlayPronunciation}
            className={styles.listen}
            data-playing={isPlaying}
            disabled={isPlaying}
            aria-label={intl.formatMessage({ id: 'common.listen', defaultMessage: 'Listen to pronunciation' })}
          >
            <Volume2 size={22} aria-hidden="true" />
            {cleanTranscription && <span className={styles.sound}>[{cleanTranscription}]</span>}
          </button>
        )}
      </div>
      <PhraseExample context={context} word={word} onWordClick={onWordClick} />
    </>
  );

  const renderMeaning = () => {
    const translation = (translatedText || '').trim();
    const explanation = (definition || '').trim();
    const meaning = translation || explanation || '—';
    return (
      <>
        <h2 className={styles.meaning} data-long={meaning.length > 60}>{meaning}</h2>
        {translation && explanation && explanation !== translation && <p className={styles.definition}>{explanation}</p>}
      </>
    );
  };

  return (
    <>
      <p className={styles.kicker}>
        {isRevealed ? intl.formatMessage({ id: 'flashcards.checkAnswer' })
          : isProduction ? intl.formatMessage({ id: 'flashcards.recallWord' })
            : intl.formatMessage({ id: 'flashcards.recallMeaning' })}
      </p>
      {isProduction ? renderMeaning() : renderWord()}
      <div className={styles.answer} aria-live="polite">
        {isRevealed && (
          <>
            {isProduction ? renderWord() : renderMeaning()}
            {note?.trim() && <p className={styles.note}>{note}</p>}
            {imageUrl?.trim() && !imageFailed && (
              <img src={imageUrl} alt="" className={styles.image} onError={() => setImageFailed(true)} />
            )}
          </>
        )}
      </div>
    </>
  );
};

export default Flashcard;

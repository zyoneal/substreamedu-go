import React from 'react';

import Volume2 from 'lucide-react/dist/esm/icons/volume-2';
import { useIntl } from 'react-intl';
import { ExpandCard } from '../ui/ExpandCard';
import { decodeHtmlEntities } from './utils/storyHighlightUtils';
import styles from './Flashcard.module.css';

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
  onRevealNext: () => void;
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
  onRevealNext,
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

  const wordToGaps = (text: string): string => {
    return text.replace(/[^\s]/g, '_');
  };

  const handleWordAction = (e: React.MouseEvent | React.KeyboardEvent) => {
    e.stopPropagation();
    onWordClick();
  };

  const handlePlayClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    onPlayPronunciation();
  };

  const renderContextNodes = (forceShowWord = false): React.ReactNode => {
    if (!context || !word) {
      return null;
    }

    const decoded = decodeHtmlEntities(context)
      .replace(/\u00a0/g, ' ')
      .trim()
      .replace(/^["“«]+|["”»]+$/g, '')
      .trim();

    if (!decoded) {
      return null;
    }

    const escapedWord = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`(${escapedWord})`, 'gi');
    const parts = decoded.split(regex);
    const shouldShowWord = forceShowWord || revealLevel >= 1;

    return (
      <>
        &ldquo;
        {parts.map((part, idx) => {
          if (!part) return null;
          const isMatch = part.toLowerCase() === word.toLowerCase();
          if (!isMatch) {
            return <React.Fragment key={idx}>{part}</React.Fragment>;
          }
          if (shouldShowWord) {
            return (
              <button
                type="button"
                key={idx}
                className={styles.contextHighlight}
                onClick={handleWordAction}
                style={{ background: 'transparent', border: 'none', padding: 0, font: 'inherit', fontWeight: 600 }}
              >
                {part}
              </button>
            );
          }
          return (
            <span key={idx} className={styles.contextGap}>
              {wordToGaps(word)}
            </span>
          );
        })}
        &rdquo;
      </>
    );
  };

  const isProduction = cardType === 1;
  const isRevealed = revealLevel >= 1;

  const renderDefinitionTranslation = () => {
    const hasDef = definition && definition.trim();
    const hasTrans = translatedText && translatedText.trim();
    if (!hasDef && !hasTrans) return <h2 className={styles.definition}>—</h2>;

    return (
      <h2 className={styles.definition}>
        {hasDef && hasTrans ? `${definition} (${translatedText})` : (hasDef || translatedText)}
      </h2>
    );
  };

  const renderWordStage = () => {
    const hasWord = Boolean(word.trim());
    return (
      <div className={styles.wordSection}>
        <h1 className={styles.word}>
          <button
            type="button"
            onClick={handleWordAction}
            style={{ all: 'inherit', background: 'transparent', border: 'none', padding: 0, margin: 0, cursor: 'pointer' }}
          >
            {word}
          </button>
        </h1>

        {hasWord ? (
          <button
            type="button"
            onClick={handlePlayClick}
            className={`${styles.phoneticPill} ${!cleanTranscription ? styles.phoneticPillIconOnly : ''} ${isPlaying ? styles.playing : ''}`}
            disabled={isPlaying}
            aria-label={intl.formatMessage({ id: 'common.listen', defaultMessage: 'Listen to pronunciation' })}
          >
            <Volume2 className={styles.audioIcon} aria-hidden="true" />
            {cleanTranscription && (
              <span className={styles.transcription}>[{cleanTranscription}]</span>
            )}
          </button>
        ) : (
          cleanTranscription && (
            <p className={styles.transcriptionStandalone}>[{cleanTranscription}]</p>
          )
        )}
      </div>
    );
  };

  const renderContextBlock = () => {
    const nodes = renderContextNodes(true);
    if (!nodes) return null;
    return (
      <div className={styles.contextSection}>
        <p className={styles.context}>{nodes}</p>
      </div>
    );
  };

  const renderFrontContent = () => {
    if (isProduction) {
      return <>{renderDefinitionTranslation()}</>;
    }
    return (
      <>
        {renderWordStage()}
        {renderContextBlock()}
      </>
    );
  };

  const renderBackContent = () => {
    return (
      <div className={styles.backContent}>
        {!isProduction && renderDefinitionTranslation()}
        {isProduction && renderWordStage()}
        {isProduction && renderContextBlock()}

        {Boolean(note && note.trim()) && (
          <div className={styles.noteSection}>
            <p className={styles.noteText}>{note}</p>
          </div>
        )}

        {Boolean(imageUrl && imageUrl.trim() && !imageFailed) && (
          <div className={styles.imageSection}>
            <img
              src={imageUrl}
              alt=""
              className={styles.image}
              onError={() => setImageFailed(true)}
            />
          </div>
        )}
      </div>
    );
  };

  const summaryContent = (
    <>
      <div className={styles.frontSide}>
        {renderFrontContent()}
      </div>

      {!isRevealed && (
        <div
          className={styles.revealHint}
          onClick={(e) => {
            e.stopPropagation();
            onRevealNext();
          }}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onRevealNext();
            }
          }}
        >
          <p className={styles.hintText}>
            {intl.formatMessage({ id: 'flashcards.tapToReveal', defaultMessage: 'Tap to reveal' })}
          </p>
        </div>
      )}
    </>
  );

  const detailsContent = (
    <>
      <hr className={styles.divider} />
      <div className={styles.backSide}>
        {renderBackContent()}
      </div>
    </>
  );

  return (
    <ExpandCard
      expanded={isRevealed}
      onExpand={onRevealNext}
      summary={summaryContent}
      details={detailsContent}
      className={styles.ankiCard}
    />
  );
};

export default Flashcard;
import React, { useState } from 'react';
import { useIntl } from 'react-intl';
import { Play } from 'lucide-react';
import { VideoGrammarMatch } from '../../../utils/grammarDetector';
import { Modal } from '../../ui/modal';
import parts from '../../ui/windowParts.module.css';

interface VideoGrammarIndexModalProps {
  isOpen: boolean;
  onClose: () => void;
  grammarMatches: VideoGrammarMatch[];
  onSelectGrammarCue: (match: VideoGrammarMatch) => void;
}

export const VideoGrammarIndexModal: React.FC<VideoGrammarIndexModalProps> = ({
  isOpen,
  onClose,
  grammarMatches,
  onSelectGrammarCue
}) => {
  const intl = useIntl();
  const [selectedCefr, setSelectedCefr] = useState<string>('all');

  const countOf = (level: string) => (level === 'all' ? grammarMatches : grammarMatches.filter(m => m.grammar.cefrLevel === level)).length;

  const filteredMatches = selectedCefr === 'all'
    ? grammarMatches
    : grammarMatches.filter(m => m.grammar.cefrLevel === selectedCefr);

  const renderHighlightedSnippet = (text: string, matchedSegment: string) => {
    const idx = text.toLowerCase().indexOf(matchedSegment.toLowerCase());
    if (idx === -1) {
      return <span>{text}</span>;
    }
    const before = text.slice(0, idx);
    const highlighted = text.slice(idx, idx + matchedSegment.length);
    const after = text.slice(idx + matchedSegment.length);

    return (
      <>
        {before}
        <mark>{highlighted}</mark>
        {after}
      </>
    );
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} size="xl">
      <Modal.Header
        title={intl.formatMessage({ id: 'grammar.title', defaultMessage: 'Grammar in this Video' })}
        subtitle={intl.formatMessage({ id: 'grammar.detected', defaultMessage: '{count, plural, one {# authentic pattern detected} other {# authentic patterns detected}}' }, { count: grammarMatches.length })}
        onClose={onClose}
      />
      <Modal.Body className={parts.stack}>
        <div className={parts.boxes}>
          {['all', 'B1', 'B2', 'C1'].map(level => (
            <button key={level} type="button" className={parts.box} aria-pressed={selectedCefr === level} onClick={() => setSelectedCefr(level)}>
              {level === 'all' ? intl.formatMessage({ id: 'grammar.all', defaultMessage: 'All' }) : level} · {countOf(level)}
            </button>
          ))}
        </div>
        {filteredMatches.length === 0 ? (
          <p className={parts.lead}>{intl.formatMessage({ id: 'grammar.empty', defaultMessage: 'No grammar patterns match the selected filter.' })}</p>
        ) : (
          <ul className={parts.list}>
            {filteredMatches.map(item => (
              <li key={item.id} className={parts.line}>
                <button type="button" className={parts.row}
                  data-tip={intl.formatMessage({ id: 'grammar.jump', defaultMessage: 'Jump to timestamp and review' })}
                  onClick={() => {
                    onSelectGrammarCue(item);
                    onClose();
                  }}>
                  <span>
                    <b>{item.grammar.name} · {item.grammar.cefrLevel}</b>
                    <small className={parts.phrase} lang="en">{renderHighlightedSnippet(item.text, item.grammar.matchedText)}</small>
                  </span>
                  <span className={parts.time}>{item.formattedTimestamp}</span>
                  <Play size={20} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </Modal.Body>
    </Modal>
  );
};

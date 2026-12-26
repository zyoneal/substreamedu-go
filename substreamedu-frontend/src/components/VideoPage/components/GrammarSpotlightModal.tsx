import React, { useState, useEffect, useContext, useMemo } from 'react';
import { useIntl } from 'react-intl';
import { Check, X } from 'lucide-react';
import { DetectedGrammarPoint, getNativeExplanation } from '../../../utils/grammarDetector';
import { DictionaryService, AnalyzeGrammarResponse } from '../../../services/DictionaryService';
import { nativeLanguage } from '../../../utils/ukraine';
import { LanguageContext } from '../../LanguageContext';
import { Button } from '../../ui/button';
import { Modal } from '../../ui/modal';
import parts from '../../ui/windowParts.module.css';
import styles from './GrammarSpotlightModal.module.css';

interface GrammarSpotlightModalProps {
  isOpen: boolean;
  onClose: () => void;
  grammarPoint: DetectedGrammarPoint | null;
  fullSentence: string;
  extendedContext?: string;
  learningLanguage?: string;
  fluentLanguage?: string;
}

export const GrammarSpotlightModal: React.FC<GrammarSpotlightModalProps> = ({
  isOpen,
  onClose,
  grammarPoint,
  fullSentence,
  extendedContext,
  learningLanguage = 'en',
  fluentLanguage
}) => {
  const intl = useIntl();
  const { fluentLanguage: contextFluentLanguage } = useContext(LanguageContext);
  const activeFluentLanguage = nativeLanguage(
    contextFluentLanguage ||
    (typeof window !== 'undefined' ? localStorage.getItem('fluentLanguage') || localStorage.getItem('fluent_language') : null) ||
    fluentLanguage
  );
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [isCorrect, setIsCorrect] = useState<boolean | null>(null);
  const [isDeepDiving, setIsDeepDiving] = useState(false);
  const [deepDiveData, setDeepDiveData] = useState<AnalyzeGrammarResponse | null>(null);

  const quizOptions = useMemo(() => {
    if (!grammarPoint?.miniQuiz?.options) return [];
    const arr = [...grammarPoint.miniQuiz.options];
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }, [grammarPoint]);

  useEffect(() => {
    if (isOpen) {
      setSelectedOption(null);
      setIsCorrect(null);
      setIsDeepDiving(false);
      setDeepDiveData(null);
    }
  }, [isOpen, grammarPoint]);

  if (!grammarPoint) {
    return null;
  }

  const handleOptionClick = (option: string) => {
    setSelectedOption(option);
    const correct = option === grammarPoint.miniQuiz.answer;
    setIsCorrect(correct);
  };

  const handleDeepDive = async () => {
    if (isDeepDiving) return;
    setIsDeepDiving(true);
    try {
      const response = await DictionaryService.analyzeGrammar({
        sentence: fullSentence,
        extendedContext,
        ruleHint: grammarPoint.tag,
        learningLanguage,
        fluentLanguage: activeFluentLanguage
      });
      if (response) {
        setDeepDiveData(response);
      }
    } catch (err) {
      console.error('Failed to deep dive into grammar', err);
    } finally {
      setIsDeepDiving(false);
    }
  };

  const nativeExplanationText = grammarPoint
    ? (getNativeExplanation(grammarPoint.tag, activeFluentLanguage) || grammarPoint.nativeExplanation)
    : '';

  // Split sentence around the matched grammar pattern for optical highlight
  const renderHighlightedSentence = () => {
    const text = fullSentence.trim();
    const match = grammarPoint.matchedText;
    const idx = text.toLowerCase().indexOf(match.toLowerCase());

    if (idx === -1) {
      return <span>{text}</span>;
    }

    const before = text.slice(0, idx);
    const highlighted = text.slice(idx, idx + match.length);
    const after = text.slice(idx + match.length);

    return (
      <>
        {before}
        <mark>{highlighted}</mark>
        {after}
      </>
    );
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} size="lg">
      <Modal.Header title={grammarPoint.name} subtitle={grammarPoint.cefrLevel} onClose={onClose} />
      <Modal.Body className={parts.stack}>
        <div>
          <span className={parts.label}>{intl.formatMessage({ id: 'grammar.spoken', defaultMessage: 'Spoken in Video' })}</span>
          <p className={parts.said} lang={learningLanguage}>{renderHighlightedSentence()}</p>
        </div>

        <div>
          <span className={parts.label}>{intl.formatMessage({ id: 'grammar.formula', defaultMessage: 'Structure Formula' })}</span>
          <p className={styles.formula}>{grammarPoint.formula}</p>
          {grammarPoint.formulaNote && <p className={parts.quiet}>{grammarPoint.formulaNote}</p>}
        </div>

        <div className={styles.meaning}>
          <p>{grammarPoint.explanation}</p>
          {nativeExplanationText && <p>{nativeExplanationText}</p>}
        </div>

        <section className={styles.quiz}>
          <h3 className={parts.heading}>{intl.formatMessage({ id: 'grammar.quiz', defaultMessage: 'Quick Knowledge Check' })}</h3>
          <p>{grammarPoint.miniQuiz.question}</p>
          <div className={parts.boxes}>
            {quizOptions.map(option => {
              const isSelected = selectedOption === option;
              return (
                <button key={option} type="button" className={parts.box} aria-pressed={isSelected}
                  data-answer={isSelected ? (isCorrect ? 'right' : 'wrong') : undefined} onClick={() => handleOptionClick(option)}>
                  {option}
                  {isSelected && (isCorrect ? <Check size={20} aria-hidden="true" /> : <X size={20} aria-hidden="true" />)}
                </button>
              );
            })}
          </div>
          <p role="status">
            {selectedOption !== null && (isCorrect
              ? <><strong>{intl.formatMessage({ id: 'grammar.right', defaultMessage: 'Spot on!' })}</strong> {grammarPoint.miniQuiz.explanation}</>
              : <><strong>{intl.formatMessage({ id: 'grammar.wrong', defaultMessage: 'Not quite.' })}</strong> {grammarPoint.miniQuiz.hint}</>)}
          </p>
        </section>

        {deepDiveData && (
          <section className={styles.quiz}>
            <h3 className={parts.heading}>{intl.formatMessage({ id: 'grammar.aiTitle', defaultMessage: 'AI Linguistic Breakdown' })}</h3>
            <p>{deepDiveData.explanation}</p>
            {deepDiveData.nativeExplanation && <p>{deepDiveData.nativeExplanation}</p>}
          </section>
        )}
      </Modal.Body>
      <Modal.Footer>
        {!deepDiveData && (
          <Button type="button" variant="secondary" onClick={handleDeepDive} disabled={isDeepDiving}
            data-tip={intl.formatMessage({ id: 'grammar.aiButtonHint', defaultMessage: 'Request deep linguistic AI analysis for this sentence' })}>
            {isDeepDiving
              ? intl.formatMessage({ id: 'grammar.analyzing', defaultMessage: 'Analyzing...' })
              : intl.formatMessage({ id: 'grammar.aiButton', defaultMessage: 'AI Breakdown' })}
          </Button>
        )}
        <Button type="button" onClick={onClose}>{intl.formatMessage({ id: 'grammar.gotIt', defaultMessage: 'Got it' })}</Button>
      </Modal.Footer>
    </Modal>
  );
};

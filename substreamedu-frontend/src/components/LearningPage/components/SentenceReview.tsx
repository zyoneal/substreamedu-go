import React, { useEffect, useRef } from 'react';
import { IntlShape, useIntl } from 'react-intl';
import { Check, Volume2, X } from 'lucide-react';
import type { EvaluateSentenceResult } from '../../../services/DictionaryService';
import { CopyButton } from '../../ui';
import { prefersReducedMotion } from '../../PhraseStage/usePhraseStage';
import type { DictionaryItem } from '../hooks/useFlashcardsSession';
import { WordMark, wordOf } from './WordBars';
import styles from './Workspace.module.css';

type Review = Pick<EvaluateSentenceResult, 'is_correct' | 'status' | 'feedback' | 'improved_version' | 'word_checks'>;

/** The sound of the improved version has no card. */
const IMPROVED = -1;
const plain = (text?: string | null) => (text || '').trim().toLowerCase();

export function markInReview(intl: IntlShape, review: Review, card: Pick<DictionaryItem, 'highlightedText'>, index: number): WordMark | null {
    const checks = review.word_checks || [];
    const check = checks.find(({ word }) => plain(word) === plain(wordOf(card))) ?? checks[index];
    if (!check) return null;
    if (check.used && check.accurate) return { done: true, text: intl.formatMessage({ id: 'flashcards.pair.included', defaultMessage: 'Included' }) };
    return {
        done: false,
        text: check.used
            ? intl.formatMessage({ id: 'flashcards.pair.checkUsage', defaultMessage: 'check usage' })
            : intl.formatMessage({ id: 'flashcards.pair.required', defaultMessage: 'Use in sentence' }),
    };
}

const verdictOf = (intl: IntlShape, status: string) => {
    switch (status) {
        case 'native': return intl.formatMessage({ id: 'flashcards.pair.statusNative', defaultMessage: 'Native' });
        case 'natural': return intl.formatMessage({ id: 'flashcards.pair.statusNatural', defaultMessage: 'Natural' });
        case 'minor_issues': return intl.formatMessage({ id: 'flashcards.pair.statusMinorIssues', defaultMessage: 'Needs polish' });
        default: return intl.formatMessage({ id: 'flashcards.pair.statusIncorrect', defaultMessage: 'Needs correction' });
    }
};

interface Props {
    review: Review;
    sentence: string;
    playingItemId: number | null;
    onPlay: (text: string, id: number) => void;
    /** Other words for the verdict than the grade of the sentence. */
    verdict?: string;
}

/** What the teacher says about the sentence, and a better one on its own sheet. */
export function SentenceReview({ review, sentence, playingItemId, onPlay, verdict }: Props) {
    const intl = useIntl();
    const ref = useRef<HTMLElement>(null);
    useEffect(() => {
        ref.current?.scrollIntoView?.({ block: 'nearest', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
    }, [review]);
    const improved = review.improved_version?.trim();
    const Icon = review.is_correct ? Check : X;
    return (
        <section ref={ref} className={styles.review} role="status" data-testid="ai-eval-feedback">
            <h3 className={styles.verdict}><Icon aria-hidden="true" />{verdict ?? verdictOf(intl, review.status)}</h3>
            <p className={styles.feedback}>{review.feedback}</p>
            {improved && (!review.is_correct || plain(improved) !== plain(sentence)) && (
                <div data-testid="ai-correction-box">
                    <p className={styles.label}>
                        {review.is_correct
                            ? intl.formatMessage({ id: 'flashcards.pair.polishLabel', defaultMessage: 'Even more natural' })
                            : intl.formatMessage({ id: 'flashcards.pair.correctionLabel', defaultMessage: 'How to say it correctly' })}
                    </p>
                    <div className={styles.sheet} data-tone="better">
                        <p className={styles.sentence} lang="en">{improved}</p>
                        <div className={styles.tools}>
                            <button type="button" onClick={() => onPlay(improved, IMPROVED)} disabled={playingItemId === IMPROVED}
                                aria-label={intl.formatMessage({ id: 'flashcards.pair.listenCorrected', defaultMessage: 'Listen to corrected sentence' })}>
                                <Volume2 size={22} aria-hidden="true" />
                            </button>
                            <CopyButton text={improved} variant="ghost"
                                ariaLabel={intl.formatMessage({ id: 'flashcards.pair.copyCorrected', defaultMessage: 'Copy corrected sentence' })}
                                copiedLabel={intl.formatMessage({ id: 'common.copied', defaultMessage: 'Copied' })} />
                        </div>
                    </div>
                </div>
            )}
        </section>
    );
}

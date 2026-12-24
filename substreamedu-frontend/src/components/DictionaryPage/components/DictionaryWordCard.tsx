import React from 'react';
import { useIntl } from 'react-intl';
import { Link } from 'react-router-dom';
import { Volume2, Folder, Edit, Trash2, Clock } from 'lucide-react';
import { Badge } from '../../ui';
import { DictionaryItem, getHighlightedParts } from '../utils/dictionaryUtils';
import { buildVideoJumpUrl, formatTimestampSec } from '../../../utils/videoTimestampUtils';
import { useSourceTitle } from '../../../hooks/useSourceTitle';
import { translateSource } from '../../../locales/knownMessages';
import styles from '../DictionaryPage.module.css';

export interface DictionaryWordCardProps {
    word: DictionaryItem;
    index: number;
    isDuplicate?: boolean;
    onEdit: (word: DictionaryItem) => void;
    onDelete: (resourceName: string, id: number) => void;
    onListen: (text: string) => void;
}

export const DictionaryWordCard: React.FC<DictionaryWordCardProps> = ({
    word,
    index,
    isDuplicate = false,
    onEdit,
    onDelete,
    onListen,
}) => {
    const intl = useIntl();
    const getMasteryStatus = () => {
        const reviews = word.totalReviews ?? word.reviewCount ?? 0;
        if (word.mastered || word.status === 'mastered') {
            return { label: intl.formatMessage({ id: 'dictionary.levelMastered', defaultMessage: 'Mastered' }), variant: 'srs-mastered' as const };
        }
        if (reviews > 5) {
            return { label: intl.formatMessage({ id: 'dictionary.levelAdvanced', defaultMessage: 'Advanced' }), variant: 'srs-learning' as const };
        }
        if (reviews > 2) {
            return { label: intl.formatMessage({ id: 'dictionary.levelReviewing', defaultMessage: 'Reviewing' }), variant: 'srs-learning' as const };
        }
        if (reviews > 0 || word.status === 'learning' || word.status === 'review') {
            return { label: intl.formatMessage({ id: 'dictionary.levelLearning', defaultMessage: 'Learning' }), variant: 'srs-learning' as const };
        }
        return { label: intl.formatMessage({ id: 'dictionary.levelNew', defaultMessage: 'New' }), variant: 'srs-new' as const };
    };

    const mastery = getMasteryStatus();
    const definition = word.definition?.trim();
    const translation = word.translatedText?.trim();
    const rawTranscription = word.transcription?.trim();
    const cleanTranscription = rawTranscription
        ? rawTranscription.replace(/^[/\[\s]+|[/\]\s]+$/g, '').trim()
        : '';
    const hasContext = Boolean(
        word.context &&
        word.context.trim().toLowerCase() !== (word.highlightedText || '').trim().toLowerCase()
    );
    const sourceLabel = translateSource(intl, useSourceTitle(word.resourceName || 'vault'));

    return (
        <article
            key={word.id || `word-${index}`}
            className={`${styles.wordCard} ${isDuplicate ? styles.wordCardDuplicate : ''}`.trim()}
            data-duplicate={isDuplicate ? 'true' : undefined}
        >
            {/* Column 1: Headword, Phonetics, Meaning */}
            <div className={styles.wordPrimaryCol}>
                <div className={styles.wordTitleRow}>
                    <button
                        type="button"
                        onClick={() => onListen(word.highlightedText || '')}
                        className={styles.wordClickableTitle}
                        title={intl.formatMessage({ id: 'dictionary.listenYouGlish', defaultMessage: 'Listen to pronunciation on YouGlish' })}
                        aria-label={intl.formatMessage({ id: 'dictionary.listenYouGlish', defaultMessage: 'Listen to pronunciation on YouGlish' })}
                    >
                        <span>{word.highlightedText || intl.formatMessage({ id: 'dictionary.untitledWord', defaultMessage: 'Untitled Word' })}</span>
                        <Volume2 className={styles.soundWaveIcon} aria-hidden="true" />
                    </button>
                    {cleanTranscription && (
                        <span className={styles.wordTranscription}>
                            [{cleanTranscription}]
                        </span>
                    )}
                </div>

                {(definition || (translation && translation !== definition)) && (
                    <div className={styles.wordDefinitionBox}>
                        {definition && (
                            <p className={styles.wordDefinitionText}>
                                {definition}
                            </p>
                        )}
                        {translation && translation !== definition && (
                            <p className={styles.wordTranslationText}>
                                {translation}
                            </p>
                        )}
                    </div>
                )}
            </div>

            {/* Column 2: Unboxed Editorial Context, Note & Quiet Metadata */}
            <div className={styles.wordContextCol}>
                {hasContext && word.context && (
                    <p className={styles.contextQuoteBox}>
                        {getHighlightedParts(word.context, word.highlightedText || '', styles.contextHighlight)}
                    </p>
                )}

                {word.note && word.note.trim() && (
                    <p className={styles.wordNoteBox}>
                        {word.note}
                    </p>
                )}

                <div className={styles.wordMetaRow}>
                    <span className={styles.sourcePill} title={sourceLabel}>
                        <Folder size={11} aria-hidden="true" />
                        <span className={styles.sourcePillText}>{sourceLabel}</span>
                    </span>

                    {word.timestampSec !== null && word.timestampSec !== undefined && (
                        (() => {
                            const jumpUrl = buildVideoJumpUrl(word.resourceName, word.sourceUrl, word.timestampSec);
                            const formatted = formatTimestampSec(word.timestampSec);
                            return jumpUrl ? (
                                <Link
                                    to={jumpUrl}
                                    className={styles.timestampJumpLink}
                                    title={intl.formatMessage({ id: 'common.jumpToVideo', defaultMessage: 'Jump to {time} in video' }, { time: formatted })}
                                    aria-label={intl.formatMessage({ id: 'common.jumpToVideo', defaultMessage: 'Jump to {time} in video' }, { time: formatted })}
                                >
                                    <Clock size={11} aria-hidden="true" />
                                    <span>{formatted}</span>
                                </Link>
                            ) : (
                                <span className={styles.timestampBadge}>
                                    <Clock size={11} aria-hidden="true" />
                                    <span>{formatted}</span>
                                </span>
                            );
                        })()
                    )}

                    {word.tags && word.tags.length > 0 && (
                        <div className={styles.wordTagsRow}>
                            {word.tags.slice(0, 4).map((tag, tagIdx) => (
                                <span key={tagIdx} className={styles.tagPill}>
                                    #{tag}
                                </span>
                            ))}
                        </div>
                    )}
                </div>
            </div>

            {/* Column 3: Quiet Mastery Indicator & Ghost Actions */}
            <div className={styles.wordActionsCol}>
                <Badge variant={mastery.variant}>{mastery.label}</Badge>

                <div className={styles.actionButtonsGroup}>
                    <button
                        type="button"
                        className={styles.actionIconBtn}
                        onClick={() => onEdit(word)}
                        title={intl.formatMessage({ id: 'dictionary.editWord', defaultMessage: 'Edit word' })}
                        aria-label={intl.formatMessage({ id: 'dictionary.editWord', defaultMessage: 'Edit word' })}
                    >
                        <Edit size={14} aria-hidden="true" />
                    </button>
                    <button
                        type="button"
                        className={`${styles.actionIconBtn} ${styles.actionIconBtnDelete}`}
                        onClick={() => onDelete(word.resourceName, word.id)}
                        title={intl.formatMessage({ id: 'dictionary.deleteWord', defaultMessage: 'Delete word' })}
                        aria-label={intl.formatMessage({ id: 'dictionary.deleteWord', defaultMessage: 'Delete word' })}
                    >
                        <Trash2 size={14} aria-hidden="true" />
                    </button>
                </div>
            </div>
        </article>
    );
};

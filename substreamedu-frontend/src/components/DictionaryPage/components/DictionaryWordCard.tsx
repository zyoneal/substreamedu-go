import React from 'react';
import { useIntl } from 'react-intl';
import { Link } from 'react-router-dom';
import { Volume2, Folder, Edit, Trash2, Clock } from 'lucide-react';
import { DictionaryItem, getHighlightedParts } from '../utils/dictionaryUtils';
import { buildVideoJumpUrl, formatTimestampSec } from '../../../utils/videoTimestampUtils';
import { useSourceTitle } from '../../../hooks/useSourceTitle';
import { translateSource } from '../../../locales/knownMessages';
import { levelOf, WordLevel } from '../city/plan';
import styles from '../DictionaryPage.module.css';

export interface DictionaryWordCardProps {
    word: DictionaryItem;
    index: number;
    /** The level the city shows; without it the level is taken from the word itself. */
    level?: WordLevel;
    isDuplicate?: boolean;
    deleting?: boolean;
    onEdit: (word: DictionaryItem) => void;
    onDelete: (resourceName: string, id: number) => void;
    onListen: (text: string) => void;
}

export const DictionaryWordCard: React.FC<DictionaryWordCardProps> = ({
    word,
    index,
    level = levelOf(word),
    isDuplicate = false,
    deleting,
    onEdit,
    onDelete,
    onListen,
}) => {
    const intl = useIntl();
    const levelName = {
        mastered: intl.formatMessage({ id: 'dictionary.levelMastered', defaultMessage: 'Mastered' }),
        learning: intl.formatMessage({ id: 'dictionary.levelLearning', defaultMessage: 'Learning' }),
        new: intl.formatMessage({ id: 'dictionary.levelNew', defaultMessage: 'New' }),
    }[level];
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
            aria-label={word.highlightedText || undefined}
            data-duplicate={isDuplicate ? 'true' : undefined}
        >
            {/* Column 1: Headword, Phonetics, Meaning */}
            <div className={styles.wordPrimaryCol}>
                <div className={styles.wordTitleRow}>
                    <button
                        type="button"
                        onClick={() => onListen(word.highlightedText || '')}
                        className={styles.wordClickableTitle}
                        data-tip={intl.formatMessage({ id: 'dictionary.listenYouGlish', defaultMessage: 'Listen to pronunciation on YouGlish' })}
                        aria-label={`${word.highlightedText || ''} · ${intl.formatMessage({ id: 'dictionary.listenYouGlish', defaultMessage: 'Listen to pronunciation on YouGlish' })}`}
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
                        {translation && translation !== definition && (
                            <p className={styles.wordTranslationText}>
                                {translation}
                            </p>
                        )}
                        {definition && (
                            <p className={styles.wordDefinitionText}>
                                {definition}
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
                    <span className={styles.sourcePill} data-tip={sourceLabel}>
                        <Folder size={14} aria-hidden="true" />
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
                                    data-tip={intl.formatMessage({ id: 'common.jumpToVideo', defaultMessage: 'Jump to {time} in video' }, { time: formatted })}
                                    aria-label={intl.formatMessage({ id: 'common.jumpToVideo', defaultMessage: 'Jump to {time} in video' }, { time: formatted })}
                                >
                                    <Clock size={14} aria-hidden="true" />
                                    <span>{formatted}</span>
                                </Link>
                            ) : (
                                <span className={styles.timestampBadge}>
                                    <Clock size={14} aria-hidden="true" />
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
                <span className={styles.level} data-level={level}>{levelName}</span>

                <div className={styles.actionButtonsGroup}>
                    <button
                        type="button"
                        className={styles.actionIconBtn}
                        disabled={deleting}
                        onClick={() => onEdit(word)}
                        data-tip={intl.formatMessage({ id: 'dictionary.editWord', defaultMessage: 'Edit word' })}
                        aria-label={intl.formatMessage({ id: 'dictionary.editWord', defaultMessage: 'Edit word' })}
                    >
                        <Edit size={18} aria-hidden="true" />
                    </button>
                    <button
                        type="button"
                        className={`${styles.actionIconBtn} ${styles.actionIconBtnDelete}`}
                        disabled={deleting}
                        onClick={() => onDelete(word.resourceName, word.id)}
                        data-tip={intl.formatMessage({ id: 'dictionary.deleteWord', defaultMessage: 'Delete word' })}
                        aria-label={intl.formatMessage({ id: 'dictionary.deleteWord', defaultMessage: 'Delete word' })}
                    >
                        <Trash2 size={18} aria-hidden="true" />
                    </button>
                </div>
            </div>
        </article>
    );
};

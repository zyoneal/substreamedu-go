import React from 'react';
import { useIntl } from 'react-intl';
import { ArrowRight, CheckCircle2, RefreshCw } from 'lucide-react';
import { translateKnown } from '../../../locales/knownMessages';
import { EmptyNote } from './EmptyNote';
import styles from '../DictionaryPage.module.css';

interface Props {
    themes: { categoryName: string; numberOfWords: number }[];
    query: string;
    isCategorizing: boolean;
    categorizeProgress: { processed: number; total: number; remaining: number } | null;
    categorizeMessage: string | null;
    onCategorize: () => void;
    onOpen: (name: string) => void;
}

export const ThemesView: React.FC<Props> = ({
    themes, query, isCategorizing, categorizeProgress, categorizeMessage, onCategorize: handleRunCategorize, onOpen,
}) => {
    const intl = useIntl();
    const isCategorizeUpToDate = !isCategorizing && categorizeProgress !== null && categorizeProgress.remaining === 0;

    return (
        <>
            <div className={styles.categorizeBanner}>
                <div className={styles.categorizeBannerText}>
                    <h3>{intl.formatMessage({ id: 'dictionary.categorizeTitle', defaultMessage: 'AI Semantic Categorization' })}</h3>
                    <p>
                        {intl.formatMessage({ id: 'dictionary.categorizeSubtitle', defaultMessage: 'Automatically clusters your phrasal verbs, idioms, and vocabulary into 12 semantic themes.' })}
                    </p>
                    {categorizeProgress && (
                        <div>
                            <div className={styles.categorizeProgressBar}>
                                <div
                                    className={styles.categorizeProgressFill}
                                    style={{
                                        width: `${Math.min(100, Math.round((categorizeProgress.processed / Math.max(1, categorizeProgress.total)) * 100))}%`
                                    }}
                                />
                            </div>
                            <span className={styles.categorizeStatusText}>
                                {isCategorizeUpToDate
                                    ? categorizeProgress.total > 0
                                        ? intl.formatMessage({ id: 'dictionary.categorizeAllDone', defaultMessage: '{total, plural, one {All # word categorized — up to date.} other {All # words categorized — up to date.}}' }, { total: categorizeProgress.total })
                                        : intl.formatMessage({ id: 'dictionary.categorizeNothing', defaultMessage: 'Your vocabulary is already up to date.' })
                                    : intl.formatMessage({ id: 'dictionary.categorizeProgress', defaultMessage: 'Processed {processed} / {total} words ({remaining} remaining)' }, { ...categorizeProgress })}
                            </span>
                        </div>
                    )}
                    {categorizeMessage && !categorizeProgress && (
                        <span className={styles.categorizeStatusText}>
                            {categorizeMessage}
                        </span>
                    )}
                </div>
                {isCategorizeUpToDate ? (
                    <div className={styles.categorizeDoneBadge} role="status">
                        <CheckCircle2 size={20} />
                        <span>{intl.formatMessage({ id: 'dictionary.upToDate', defaultMessage: 'Up to date' })}</span>
                    </div>
                ) : (
                    <button
                        type="button"
                        onClick={handleRunCategorize}
                        disabled={isCategorizing}
                        className={styles.boxButton}
                    >
                        <RefreshCw size={20} className={isCategorizing ? 'animate-spin' : ''} />
                        <span>{isCategorizing ? intl.formatMessage({ id: 'dictionary.categorizing', defaultMessage: 'Categorizing…' }) : intl.formatMessage({ id: 'dictionary.categorize', defaultMessage: 'Categorize Vocabulary' })}</span>
                    </button>
                )}
            </div>

            {themes.length > 0 ? (
                <div className={styles.rooms}>
                    {themes.map(({ categoryName, numberOfWords }) => (
                        <button key={categoryName} type="button" className={`${styles.room} ${styles.themeRoom}`} onClick={() => onOpen(categoryName)}>
                            <span className={styles.roomTop}>
                                {intl.formatMessage({ id: 'common.wordCount', defaultMessage: '{count, plural, one {# word} other {# words}}' }, { count: numberOfWords })}
                                <ArrowRight size={24} strokeWidth={1.75} aria-hidden="true" />
                            </span>
                            <span className={styles.roomName}>{translateKnown(intl, categoryName)}</span>
                        </button>
                    ))}
                </div>
            ) : (
                <EmptyNote
                    title={query
                        ? intl.formatMessage({ id: 'dictionary.noThemesFor', defaultMessage: 'No themes found for "{query}"' }, { query })
                        : intl.formatMessage({ id: 'dictionary.noThemes', defaultMessage: 'No Themes Categorized Yet' })}
                    text={query
                        ? intl.formatMessage({ id: 'dictionary.adjustSearch', defaultMessage: 'Try adjusting your search terms.' })
                        : intl.formatMessage({ id: 'dictionary.noThemesHint', defaultMessage: 'Run AI Semantic Categorization above to automatically cluster your words and phrases into 12 themes.' })}
                />
            )}
        </>
    );
};

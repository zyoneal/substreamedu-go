import React, { useEffect } from 'react';
import { useIntl } from 'react-intl';
import { SubtitleWithScore } from '../../../services/SubtitleService';

import X from 'lucide-react/dist/esm/icons/x';
import Download from 'lucide-react/dist/esm/icons/download';
import Star from 'lucide-react/dist/esm/icons/star';
import Zap from 'lucide-react/dist/esm/icons/zap';
import Search from 'lucide-react/dist/esm/icons/search';
import styles from './SubtitleSearchModal.module.css';

interface SubtitleSearchModalProps {
    isOpen: boolean;
    onClose: () => void;
    subtitles: SubtitleWithScore[];
    onSelectSubtitle: (subtitle: SubtitleWithScore) => void;
    onQuickTest?: (subtitle: SubtitleWithScore) => void;
    isLoading?: boolean;
    onSearchDifferentTitle?: () => void;
}

export const SubtitleSearchModal: React.FC<SubtitleSearchModalProps> = ({
    isOpen,
    onClose,
    subtitles,
    onSelectSubtitle,
    onQuickTest,
    isLoading = false,
    onSearchDifferentTitle,
}) => {
    const intl = useIntl();
    useEffect(() => {
        if (!isOpen) return;
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                onClose();
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isOpen, onClose]);

    if (!isOpen) return null;

    const getLanguageName = (code: string) => {
        const languages: { [key: string]: string } = {
            'EN': 'English',
            'RU': 'Русский',
            'ES': 'Español',
            'FR': 'Français',
            'DE': 'Deutsch',
            'IT': 'Italiano',
            'PT': 'Português',
            'PL': 'Polski',
            'UK': 'Українська',
            'AR': 'العربية',
            'TR': 'Türkçe',
        };
        return languages[code.toUpperCase()] || code;
    };

    return (
        <div
            className={styles.modalOverlay}
            onMouseDown={(e) => {
                if (e.target === e.currentTarget) onClose();
            }}
        >
            <div
                className={styles.modalContainer}
                role="dialog"
                aria-modal="true"
                aria-label={intl.formatMessage({ id: 'subs.selectDialog', defaultMessage: 'Select Subtitles' })}
            >
                <div className={styles.modalHeader}>
                    <div>
                        <h2 className={styles.modalTitle}>{intl.formatMessage({ id: 'subs.available', defaultMessage: 'Available Subtitles' })}</h2>
                        <p className={styles.warningMessage}>
                            {intl.formatMessage({ id: 'subs.sorted', defaultMessage: 'Sorted by ratings and popularity. Use Quick Test or Download.' })}
                        </p>
                    </div>
                    <div className={styles.headerActions}>
                        {onSearchDifferentTitle && (
                            <button
                                type="button"
                                onClick={onSearchDifferentTitle}
                                className={styles.searchDifferentButton}
                                title={intl.formatMessage({ id: 'subs.changeTitleHint', defaultMessage: 'Search for a different title' })}
                            >
                                <Search size={14} />
                                <span>{intl.formatMessage({ id: 'subs.changeTitle', defaultMessage: 'Change title' })}</span>
                            </button>
                        )}
                        <button onClick={onClose} className={styles.closeButton} aria-label={intl.formatMessage({ id: 'common.close', defaultMessage: 'Close' })}>
                            <X className={styles.closeIcon} />
                        </button>
                    </div>
                </div>

                <div className={styles.modalContent}>
                    {isLoading ? (
                        <div className={styles.loadingContainer}>
                            <div className={styles.spinner}></div>
                        </div>
                    ) : subtitles.length === 0 ? (
                        <div className={styles.emptyState}>
                            <p className={styles.emptyTitle}>{intl.formatMessage({ id: 'noSubtitlesFound', defaultMessage: 'No subtitles found' })}</p>
                            <p className={styles.emptyDescription}>{intl.formatMessage({ id: 'subs.uploadManually', defaultMessage: 'Try uploading subtitles manually' })}</p>
                        </div>
                    ) : (
                        <div className={styles.subtitlesList}>
                            {subtitles.map((subtitle) => (
                                <div
                                    key={subtitle.subtitlesId || subtitle.name}
                                    className={styles.subtitleCard}
                                    role="button"
                                    tabIndex={0}
                                    onClick={() => onSelectSubtitle(subtitle)}
                                    onKeyDown={(e) => {
                                        if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
                                            e.preventDefault();
                                            onSelectSubtitle(subtitle);
                                        }
                                    }}
                                >
                                    <div className={styles.subtitleCardContent}>
                                        <div className={styles.subtitleInfo}>
                                            <div className={styles.subtitleHeader}>
                                                <h3 className={styles.subtitleName}>
                                                    {subtitle.releaseName || subtitle.name}
                                                </h3>
                                            </div>

                                            <div className={styles.subtitleBadges}>
                                                <span className={`${styles.badge} ${styles.languageBadge}`}>
                                                    {getLanguageName(subtitle.language)}
                                                </span>

                                                {subtitle.fromTrusted && (
                                                    <span className={`${styles.badge} ${styles.trustedBadge}`}>
                                                        <Star className={styles.badgeIcon} />
                                                        {intl.formatMessage({ id: 'subs.trusted', defaultMessage: 'Trusted' })}
                                                    </span>
                                                )}

                                                {subtitle.hi && (
                                                    <span className={`${styles.badge} ${styles.hiBadge}`}>
                                                        {intl.formatMessage({ id: 'subs.hearingImpaired', defaultMessage: 'HI' })}
                                                    </span>
                                                )}
                                            </div>

                                            <div className={styles.subtitleMeta}>
                                                {subtitle.author && (
                                                    <span className={styles.metaItem}>{intl.formatMessage({ id: 'subs.author', defaultMessage: 'by {author}' }, { author: subtitle.author })}</span>
                                                )}
                                                {subtitle.frameRate > 0 && (
                                                    <span className={styles.metaItem}>{intl.formatMessage({ id: 'subs.fps', defaultMessage: '{count} FPS' }, { count: subtitle.frameRate })}</span>
                                                )}
                                                {subtitle.ratings > 0 && (
                                                    <span className={styles.metaItem}>
                                                        <Star className={styles.ratingIcon} />
                                                        {subtitle.ratings.toFixed(1)}
                                                    </span>
                                                )}
                                            </div>
                                        </div>

                                        <div className={styles.subtitleActions}>
                                            {onQuickTest && (
                                                <button
                                                    className={`${styles.actionButton} ${styles.quickTestButton}`}
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        onQuickTest(subtitle);
                                                    }}
                                                    title={intl.formatMessage({ id: 'subs.testHint', defaultMessage: 'Quick Test - Try without saving' })}
                                                    aria-label={intl.formatMessage({ id: 'subs.testLabel', defaultMessage: 'Test subtitle sync' })}
                                                >
                                                    <Zap className={styles.buttonIcon} />
                                                    <span className={styles.tooltip}>{intl.formatMessage({ id: 'subs.test', defaultMessage: 'Quick Test' })}</span>
                                                </button>
                                            )}
                                            <button
                                                className={`${styles.actionButton} ${styles.downloadButton}`}
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    onSelectSubtitle(subtitle);
                                                }}
                                                title={intl.formatMessage({ id: 'subs.saveHint', defaultMessage: 'Download and Save' })}
                                                aria-label={intl.formatMessage({ id: 'subs.saveLabel', defaultMessage: 'Download and apply subtitle' })}
                                            >
                                                <Download className={styles.buttonIcon} />
                                                <span className={styles.tooltip}>{intl.formatMessage({ id: 'subs.save', defaultMessage: 'Save' })}</span>
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

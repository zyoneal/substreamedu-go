import React from 'react';
import { useIntl } from 'react-intl';
import { SubtitleWithScore } from '../../../services/SubtitleService';

import { ArrowRight, Download, Star, Zap } from 'lucide-react';
import { Button } from '../../ui/button';
import { Modal } from '../../ui/modal';
import parts from '../../ui/windowParts.module.css';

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

    const saveHint = intl.formatMessage({ id: 'subs.saveHint', defaultMessage: 'Download and Save' });
    const testHint = intl.formatMessage({ id: 'subs.testHint', defaultMessage: 'Quick Test - Try without saving' });
    const facts = (subtitle: SubtitleWithScore) => [
        getLanguageName(subtitle.language),
        subtitle.fromTrusted && intl.formatMessage({ id: 'subs.trusted', defaultMessage: 'Trusted' }),
        subtitle.hi && intl.formatMessage({ id: 'subs.hearingImpaired', defaultMessage: 'HI' }),
        subtitle.author && intl.formatMessage({ id: 'subs.author', defaultMessage: 'by {author}' }, { author: subtitle.author }),
        subtitle.frameRate > 0 && intl.formatMessage({ id: 'subs.fps', defaultMessage: '{count} FPS' }, { count: subtitle.frameRate }),
    ].filter(Boolean).join(' · ');

    return (
        <Modal isOpen={isOpen} onClose={onClose} size="xl" tone="film" ariaLabel={intl.formatMessage({ id: 'subs.selectDialog', defaultMessage: 'Select Subtitles' })}>
            <Modal.Header title={intl.formatMessage({ id: 'subs.available', defaultMessage: 'Available Subtitles' })} onClose={onClose} />
            <Modal.Body className={parts.stack}>
                {isLoading ? (
                    <p role="status" className={parts.lead}>{intl.formatMessage({ id: 'window.searching', defaultMessage: 'Searching…' })}</p>
                ) : subtitles.length === 0 ? (
                    <div>
                        <h3 className={parts.heading}>{intl.formatMessage({ id: 'noSubtitlesFound', defaultMessage: 'No subtitles found' })}</h3>
                        <p className={parts.quiet}>{intl.formatMessage({ id: 'subs.uploadManually', defaultMessage: 'Try uploading subtitles manually' })}</p>
                    </div>
                ) : (
                    <>
                        <p>{intl.formatMessage({ id: 'subs.sorted', defaultMessage: 'Sorted by ratings and popularity. Use Quick Test or Download.' })}</p>
                        <ul className={parts.list}>
                            {subtitles.map((subtitle) => (
                                <li key={subtitle.subtitlesId || subtitle.name} className={`${parts.line} ${parts.wrap}`}>
                                    <button type="button" className={parts.row} onClick={() => onSelectSubtitle(subtitle)}>
                                        <span>
                                            <b>{subtitle.releaseName || subtitle.name}</b>
                                            <small>{facts(subtitle)}</small>
                                        </span>
                                        {subtitle.ratings > 0
                                            ? <span className={parts.time}><Star size={16} aria-hidden="true" style={{ display: 'inline' }} /> {subtitle.ratings.toFixed(1)}</span>
                                            : !onQuickTest && <ArrowRight size={24} aria-hidden="true" />}
                                    </button>
                                    {onQuickTest && (
                                        <button type="button" className={parts.icon} onClick={() => onQuickTest(subtitle)} data-tip={testHint}
                                            aria-label={intl.formatMessage({ id: 'subs.testLabel', defaultMessage: 'Test subtitle sync' })}>
                                            <Zap size={22} aria-hidden="true" />
                                        </button>
                                    )}
                                    <button type="button" className={parts.icon} onClick={() => onSelectSubtitle(subtitle)} data-tip={saveHint}
                                        aria-label={intl.formatMessage({ id: 'subs.saveLabel', defaultMessage: 'Download and apply subtitle' })}>
                                        <Download size={22} aria-hidden="true" />
                                    </button>
                                </li>
                            ))}
                        </ul>
                    </>
                )}
            </Modal.Body>
            {onSearchDifferentTitle && (
                <Modal.Footer>
                    <Button type="button" variant="secondary" onClick={onSearchDifferentTitle}
                        data-tip={intl.formatMessage({ id: 'subs.changeTitleHint', defaultMessage: 'Search for a different title' })}>
                        {intl.formatMessage({ id: 'subs.changeTitle', defaultMessage: 'Change title' })}
                    </Button>
                </Modal.Footer>
            )}
        </Modal>
    );
};

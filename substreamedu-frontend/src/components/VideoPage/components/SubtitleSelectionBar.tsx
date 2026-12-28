import React from 'react';
import { useIntl } from 'react-intl';
import { Search, Upload } from 'lucide-react';
import { Button } from '../../ui/button';
import { SearchableSelect } from '../../shared/SearchableSelect';
import styles from '../room/PlayerRoom.module.css';

export interface SubtitleSelectionBarProps {
    subtitles?: { name: string }[];
    fileName?: string;
    isSearchingSubtitles: boolean;
    isUploading?: boolean;
    subtitleInputRef: React.RefObject<HTMLInputElement>;
    onSelectSubtitle: (value: string) => void;
    onSearchSubtitles: () => void;
    onUploadSubtitles: (e: React.ChangeEvent<HTMLInputElement>) => void;
}

export const SubtitleSelectionBar: React.FC<SubtitleSelectionBarProps> = ({
    subtitles,
    fileName,
    isSearchingSubtitles,
    isUploading = false,
    subtitleInputRef,
    onSelectSubtitle,
    onSearchSubtitles,
    onUploadSubtitles,
}) => {
    const intl = useIntl();
    const hasSubtitles = Boolean(subtitles && subtitles.length > 0);

    return (
        <div
            data-surface="pixzen"
            className={styles.panel}
            aria-busy={isUploading || isSearchingSubtitles}
        >
                {hasSubtitles && (
                    <div className={styles.panelSelect}>
                        <SearchableSelect
                            options={subtitles || []}
                            value={fileName || ''}
                            onChange={onSelectSubtitle}
                            placeholder={intl.formatMessage({ id: 'videoPlayer.selectSubtitles' })}
                            noOptionsMessage={intl.formatMessage({ id: 'noSubtitlesFound', defaultMessage: 'No subtitles found' })}
                        />
                    </div>
                )}
                {!hasSubtitles && <p className={styles.panelText}>
                    <strong>{intl.formatMessage({ id: 'room.subtitles', defaultMessage: 'Subtitles' })}</strong>
                    <span>SRT · VTT</span>
                </p>}
                <div className={styles.panelActions}>
                    <Button type="button" variant="ghost" onClick={onSearchSubtitles}
                        className={styles.panelButton} disabled={isSearchingSubtitles || isUploading}
                        aria-label={isSearchingSubtitles ? intl.formatMessage({ id: 'subs.searchingLabel', defaultMessage: 'Searching subtitles' }) : intl.formatMessage({ id: 'subs.search', defaultMessage: 'Search Subtitles' })}>
                        <Search size={18} aria-hidden="true" />
                        {isSearchingSubtitles ? intl.formatMessage({ id: 'subs.searching', defaultMessage: 'Searching...' })
                            : intl.formatMessage({ id: 'room.search', defaultMessage: 'Search' })}
                    </Button>
                    <Button type="button" variant="ghost" onClick={() => subtitleInputRef.current?.click()}
                        className={styles.panelButton} disabled={isSearchingSubtitles || isUploading}
                        aria-label={intl.formatMessage({ id: 'subs.uploadOwn', defaultMessage: 'Upload Subtitles' })}>
                        <Upload size={18} aria-hidden="true" />
                        {isUploading ? intl.formatMessage({ id: 'subs.loading', defaultMessage: 'Loading subtitles…' })
                            : intl.formatMessage({ id: 'room.file', defaultMessage: 'Choose file' })}
                    </Button>
                </div>
                <input
                    id="subtitle-upload-player"
                    ref={subtitleInputRef}
                    type="file"
                    accept=".srt,.vtt"
                    onChange={onUploadSubtitles}
                    hidden
                />
        </div>
    );
};

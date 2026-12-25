import React, { useState } from 'react';
import { useIntl } from 'react-intl';

import { ArrowRight, Clipboard, X } from 'lucide-react';

import { GoogleDriveService } from '../../../services/GoogleDriveService';
import styles from '../hall/VideoHall.module.css';

interface GoogleDriveButtonProps {
    onFileSelected: (fileId: string, fileName: string) => void;
    /** The typed title is shown on the screen of the hall. */
    title: string;
    onTitleChange: (title: string) => void;
}

export const GoogleDriveButton: React.FC<GoogleDriveButtonProps> = ({
    onFileSelected,
    title,
    onTitleChange,
}) => {
    const intl = useIntl();
    const [linkInput, setLinkInput] = useState<string>('');
    const [error, setError] = useState<string>('');

    const trimmedInput = linkInput.trim();
    const fileId = trimmedInput ? GoogleDriveService.extractFileId(trimmedInput) : null;
    const isValid = trimmedInput.length > 0 ? Boolean(fileId) : null;

    const handleSubmit = () => {
        if (!trimmedInput) return;

        if (!fileId) {
            setError(
                intl.formatMessage({
                    id: 'videoPage.googleDriveInvalidLink',
                    defaultMessage: 'Please enter a valid Google Drive video link.',
                })
            );
            return;
        }

        setError('');
        const fileTitle = title.trim() || 'Google Drive Video';
        onFileSelected(fileId, fileTitle);
    };

    const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'Enter' && trimmedInput) {
            e.preventDefault();
            handleSubmit();
        }
    };

    const handlePasteFromClipboard = async () => {
        try {
            if (navigator.clipboard && navigator.clipboard.readText) {
                const text = await navigator.clipboard.readText();
                if (text && text.trim()) {
                    setLinkInput(text.trim());
                    setError('');
                }
            }
        } catch (clipErr) {
            console.warn('Failed to read from clipboard:', clipErr);
        }
    };

    const handleClearInput = () => {
        setLinkInput('');
        setError('');
    };

    return (
        <div className={styles.form}>
            <div className={styles.field} data-invalid={Boolean(error) || isValid === false}>
                <input
                    type="url"
                    inputMode="url"
                    aria-label={intl.formatMessage({ id: 'video.driveLabel', defaultMessage: 'Google Drive video link' })}
                    aria-invalid={Boolean(error) || isValid === false}
                    value={linkInput}
                    onChange={(e) => {
                        setLinkInput(e.target.value);
                        if (error) setError('');
                    }}
                    onKeyDown={handleKeyDown}
                    placeholder={intl.formatMessage({
                        id: 'videoPage.googleDriveLinkPlaceholder',
                        defaultMessage: 'e.g. https://drive.google.com/file/d/1BxiMVs.../view',
                    })}
                    autoComplete="off"
                    spellCheck="false"
                />
                {linkInput ? (
                    <button type="button" className={styles.fieldButton} onClick={handleClearInput}
                        aria-label={intl.formatMessage({ id: 'common.clearInput', defaultMessage: 'Clear input' })}>
                        <X size={22} aria-hidden="true" />
                    </button>
                ) : (
                    <button type="button" className={styles.fieldButton} onClick={handlePasteFromClipboard}
                        aria-label={intl.formatMessage({ id: 'video.drivePaste', defaultMessage: 'Paste Google Drive link from clipboard' })}>
                        <Clipboard size={22} aria-hidden="true" />
                    </button>
                )}
            </div>

            {error && <p className={styles.alert} role="alert">{error}</p>}

            <label className={styles.label} htmlFor="drive-title">
                {intl.formatMessage({
                    id: 'videoPage.googleDriveTitleLabel',
                    defaultMessage: 'Movie or series title (for subtitle search)',
                })}
            </label>
            <div className={styles.field}>
                <input
                    id="drive-title"
                    type="text"
                    value={title}
                    onChange={(e) => onTitleChange(e.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder={intl.formatMessage({
                        id: 'videoPage.googleDriveTitlePlaceholder',
                        defaultMessage: 'e.g. Inception 2010, Friends S01E01 (optional)',
                    })}
                    autoComplete="off"
                    spellCheck="false"
                />
            </div>

            <button type="button" className={styles.boxButton} onClick={handleSubmit} disabled={!trimmedInput || isValid === false}>
                {intl.formatMessage({ id: 'videoPage.googleDriveLoad', defaultMessage: 'Load video' })}
                <ArrowRight size={24} aria-hidden="true" />
            </button>

            <p className={styles.hint}>
                {intl.formatMessage({
                    id: 'videoPage.googleDriveSharingMessage',
                    defaultMessage:
                        'The video you select must be set to "Anyone with the link can view" in Google Drive. Otherwise, the video will not play.',
                })}
                {' '}
                {intl.formatMessage({
                    id: 'videoPage.googleDriveHint',
                    defaultMessage: 'Your videos stay in your Google Drive. We only stream them, never store them.',
                })}
            </p>
        </div>
    );
};

import React from 'react';
import { useIntl } from 'react-intl';
import { ArrowRight } from 'lucide-react';
import { GoogleDriveService } from '../../../services/GoogleDriveService';
import { Button } from '../../ui/button';
import { VideoLinkField } from './VideoLinkField';
import styles from '../hall/VideoHall.module.css';

interface GoogleDriveButtonProps {
  onFileSelected: (fileId: string, fileName: string) => void;
  title: string;
  onTitleChange: (title: string) => void;
  link: string;
  onLinkChange: (link: string) => void;
}

export function GoogleDriveButton({ onFileSelected, title, onTitleChange, link, onLinkChange }: GoogleDriveButtonProps) {
  const intl = useIntl();
  const fileId = GoogleDriveService.extractFileId(link);
  return (
    <form className={styles.form} noValidate onSubmit={event => {
      event.preventDefault();
      if (fileId) onFileSelected(fileId, title.trim() || 'Google Drive Video');
    }}>
      <VideoLinkField id="drive-url" value={link} onChange={onLinkChange}
        label={intl.formatMessage({ id: 'video.driveLabel', defaultMessage: 'Google Drive video link' })}
        placeholder={intl.formatMessage({ id: 'hall.driveLink', defaultMessage: 'Google Drive link' })}
        pasteLabel={intl.formatMessage({ id: 'video.drivePaste', defaultMessage: 'Paste Google Drive link from clipboard' })}
        error={link.trim() && !fileId ? intl.formatMessage({
          id: 'videoPage.googleDriveInvalidLink', defaultMessage: 'Please enter a valid Google Drive video link.',
        }) : undefined}
      />
      <label className={styles.label} htmlFor="drive-title">
        {intl.formatMessage({ id: 'videoPage.googleDriveTitleLabel', defaultMessage: 'Movie or series title (for subtitle search)' })}
      </label>
      <div className={styles.field}>
        <input id="drive-title" type="text" value={title} onChange={event => onTitleChange(event.target.value)}
          placeholder={intl.formatMessage({ id: 'hall.optionalTitle', defaultMessage: 'Optional' })} autoComplete="off" spellCheck={false} />
      </div>
      <Button type="submit" className={styles.boxButton} disabled={!fileId}>
        {intl.formatMessage({ id: 'videoPage.googleDriveLoad', defaultMessage: 'Load video' })}
        <ArrowRight size={22} aria-hidden="true" />
      </Button>
      <p className={styles.hint}>
        {intl.formatMessage({
          id: 'videoPage.googleDriveSharingMessage',
          defaultMessage: 'The video you select must be set to "Anyone with the link can view" in Google Drive. Otherwise, the video will not play.',
        })}{' '}
        {intl.formatMessage({
          id: 'videoPage.googleDriveHint',
          defaultMessage: 'Your videos stay in your Google Drive. We only stream them, never store them.',
        })}
      </p>
    </form>
  );
}

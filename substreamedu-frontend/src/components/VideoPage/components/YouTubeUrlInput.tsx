import React from 'react';
import { useIntl } from 'react-intl';
import { translateKnown } from '../../../locales/knownMessages';
import { YouTubeValidationResult } from '../../../utils/youtubeValidation';
import { VideoLinkField } from './VideoLinkField';
import styles from '../hall/VideoHall.module.css';

interface YouTubeUrlInputProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  validation: YouTubeValidationResult | null;
}

export function YouTubeUrlInput({ value, onChange, onSubmit, validation }: YouTubeUrlInputProps) {
  const intl = useIntl();
  return (
    <form className={styles.form} noValidate onSubmit={event => {
      event.preventDefault();
      if (validation?.isValid && value.trim()) onSubmit();
      else document.getElementById('youtube-url')?.focus();
    }}>
      <VideoLinkField id="youtube-url" value={value} onChange={onChange}
        label={intl.formatMessage({ id: 'video.urlLabel', defaultMessage: 'YouTube video URL' })}
        placeholder={intl.formatMessage({ id: 'hall.linkPlaceholder', defaultMessage: 'YouTube link' })}
        pasteLabel={intl.formatMessage({ id: 'video.pasteUrl', defaultMessage: 'Paste YouTube URL from clipboard' })}
        submitLabel={intl.formatMessage({ id: 'videoPage.watch', defaultMessage: 'Watch' })}
        error={validation?.error && translateKnown(intl, validation.error)}
        hint={intl.formatMessage({ id: 'hall.linkHint', defaultMessage: 'Choose a video or paste a link. Tap a word in the subtitles to see its translation.' })}
      />
    </form>
  );
}

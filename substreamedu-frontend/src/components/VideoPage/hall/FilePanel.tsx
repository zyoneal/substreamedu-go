import React, { RefObject } from 'react';
import { useIntl } from 'react-intl';
import { ArrowRight } from 'lucide-react';
import styles from './VideoHall.module.css';

interface Props {
  input: RefObject<HTMLInputElement>;
  onFile: (file: File) => void;
}

export function FilePanel({ input, onFile }: Props) {
  const intl = useIntl();
  return (
    <div className={styles.form}>
      <input
        ref={input}
        type="file"
        hidden
        data-testid="video-file"
        accept=".mp4,.mkv,.webm,video/*"
        onChange={event => {
          const file = event.target.files?.[0];
          event.target.value = ''; // The same file can be chosen again.
          if (file) onFile(file);
        }}
      />
      <button type="button" className={styles.boxButton} onClick={() => input.current?.click()}>
        {intl.formatMessage({ id: 'hall.chooseFile', defaultMessage: 'Choose a file' })}<ArrowRight size={24} aria-hidden="true" />
      </button>
      <p className={styles.hint}>
        {intl.formatMessage({
          id: 'hall.fileHint',
          defaultMessage: 'MP4, MKV or WebM. The video opens right from your device. Name the file like on the bar before the screen, and it is easier to find subtitles for it.',
        })}
      </p>
    </div>
  );
}

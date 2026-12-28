import React, { RefObject } from 'react';
import { useIntl } from 'react-intl';
import { FolderOpen } from 'lucide-react';
import { Button } from '../../ui/button';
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
      <Button type="button" className={styles.boxButton} onClick={() => input.current?.click()}>
        <FolderOpen size={22} aria-hidden="true" />{intl.formatMessage({ id: 'hall.chooseFile', defaultMessage: 'Choose a file' })}
      </Button>
      <p className={styles.hint}>
        {intl.formatMessage({
          id: 'hall.fileHint',
          defaultMessage: 'MP4, MKV or WebM. The video stays on your device. Include the title and year in the file name to help find subtitles.',
        })}
      </p>
    </div>
  );
}

import React, { CSSProperties } from 'react';
import { useIntl } from 'react-intl';
import { usePixzenTheme } from '../HomePage/pixzen/usePixzenTheme';
import { useRoomHeader } from '../LearningPage/room/useRoomHeader';
import { roomOfPage } from '../../routes/pageRooms';
import { LetterBlocks } from './LetterBlocks';
import styles from './LoadingPage.module.css';

/** The page that opens first is met in its own colour, with a rolling cube while its code arrives (Spec 208). */
const LoadingPage: React.FC<{ dashboardStart?: number }> = ({ dashboardStart }) => {
  const intl = useIntl();
  const room = roomOfPage(window.location.pathname);
  usePixzenTheme();
  useRoomHeader(room);

  return (
    <div className={styles.page} role="status" data-room={room ?? 'none'}
      style={room ? { '--room': `var(--scene-${room}-room)` } as CSSProperties : undefined}
      aria-label={intl.formatMessage({ id: 'common.loadingLabel', defaultMessage: 'Loading' })}>
      {dashboardStart !== undefined ? <LetterBlocks startedAt={dashboardStart} /> : <span className={styles.place} aria-hidden="true">
        <span className={styles.cube}>
          <i /><i /><i /><i /><i /><i />
        </span>
      </span>}
    </div>
  );
};

export default LoadingPage;

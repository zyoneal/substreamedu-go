import React, { useMemo } from 'react';
import { useIntl } from 'react-intl';
import { Link } from 'react-router-dom';
import { usePixzenTheme } from '../HomePage/pixzen/usePixzenTheme';
import { roomPhrase } from '../LearningPage/room/room.logic';
import { SayingRoom } from '../LearningPage/room/SayingRoom';
import room from '../LearningPage/room/Room.module.css';
import styles from './NotFoundPage.module.css';

/** A phrase for getting lost: it turns to its meaning, as every phrase here does (Spec 208). */
const NotFoundPage: React.FC = () => {
  const intl = useIntl();
  usePixzenTheme();
  const meaning = intl.formatMessage({ id: 'notFound.phrase', defaultMessage: 'Not this way' });
  const phrase = useMemo(() => roomPhrase({ key: 'lost', room: 'film', word: 'Wrong turn', translation: meaning, definition: '', production: false },
    intl.locale.split('-')[0]), [meaning, intl.locale]);
  const title = intl.formatMessage({ id: 'notFound.title', defaultMessage: 'Page Not Found' });

  return (
    <SayingRoom phrase={phrase} label={title} large>
      <p className={room.kicker}>{intl.formatMessage({ id: 'notFound.eyebrow', defaultMessage: 'Error 404' })}</p>
      <h1 className={room.title}>{title}</h1>
      <p className={room.lead}>
        {intl.formatMessage({ id: 'notFound.description', defaultMessage: 'This scene is missing from the reel. Jump back to your workspace or open a film or graded book.' })}
      </p>
      <div className={`${room.actions} ${styles.links}`}>
        <Link to="/" className={room.boxButton}>{intl.formatMessage({ id: 'notFound.home', defaultMessage: 'Return to homepage' })}</Link>
        <Link to="/videos" className={room.lineButton}>{intl.formatMessage({ id: 'notFound.videos', defaultMessage: 'Videos' })}</Link>
        <Link to="/books" className={room.lineButton}>{intl.formatMessage({ id: 'notFound.books', defaultMessage: 'Books' })}</Link>
      </div>
    </SayingRoom>
  );
};

export default NotFoundPage;

import React from 'react';
import { Link } from 'react-router-dom';
import { FormattedMessage, useIntl } from 'react-intl';
import { ArrowRight, ArrowUpRight, BookOpen, Captions, Clapperboard, FileText, Music, Youtube } from 'lucide-react';
import styles from '../css/DashboardPage.module.css';

/** The same rooms as on the public homepage: every format keeps its colour. */
const ROOMS = [
  ['Movies', Clapperboard, '/videos?tab=upload', 'film', 'MP4 · MKV'],
  ['Videos', Youtube, '/videos', 'video', 'YouTube'],
  ['Books', BookOpen, '/books', 'book', 'EPUB · TXT'],
  ['Songs', Music, '/songs', 'song', ''],
  ['Texts', FileText, '/text-paste', 'memory', 'TXT'],
  ['Subtitles', Captions, '/subtitles', 'city', 'SRT · VTT'],
] as const;

export function MaterialRooms() {
  const intl = useIntl();
  return (
    <section className={styles.materials} id="materials" aria-labelledby="materials-title">
      <h2 id="materials-title"><FormattedMessage id="nav.Materials" defaultMessage="Materials" /></h2>
      <div className={styles.rooms}>
        {ROOMS.map(([name, Icon, path, room, formats]) => (
          <Link key={name} to={path} className={styles.room} data-room={room}
            aria-describedby={formats ? `format-${room}` : undefined}
            aria-label={intl.formatMessage({ id: 'nav.' + name, defaultMessage: name })}>
            <span className={styles.roomTop} id={`format-${room}`}>
              <Icon size={24} strokeWidth={1.75} aria-hidden="true" />{formats}<ArrowUpRight size={24} strokeWidth={1.75} aria-hidden="true" />
            </span>
            <span className={styles.roomName}><FormattedMessage id={'nav.' + name} defaultMessage={name} /></span>
          </Link>
        ))}
      </div>
    </section>
  );
}

export function Classes() {
  return (
    <section className={styles.classes}>
      <h2><FormattedMessage id="dashboard.classes" defaultMessage="Classes and practice" /></h2>
      <div className={styles.doors}>
        <Link to="/groups">
          <strong><FormattedMessage id="dashboard.groups" defaultMessage="Groups and classes" /></strong>
          <span><FormattedMessage id="dashboard.groups.desc"
            defaultMessage="Join a class with an invite code, open assigned lessons, or manage your students." /></span>
          <ArrowRight size={24} strokeWidth={1.75} aria-hidden="true" />
        </Link>
        <Link to="/telegramBot">
          <strong><FormattedMessage id="dashboard.telegramBot" defaultMessage="Telegram bot practice" /></strong>
          <span><FormattedMessage id="dashboard.telegramBot.desc"
            defaultMessage="Review saved words and phrases daily in a convenient format right in Telegram." /></span>
          <ArrowRight size={24} strokeWidth={1.75} aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}

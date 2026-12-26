import React, { useState } from 'react';
import { useIntl } from 'react-intl';
import type { AnalyticsEventItem } from '../../services/AdminService';
import base from '../GroupsPage/GroupsPage.module.css';
import styles from './AdminDashboard.module.css';

const EVENTS = ['open_player', 'select_word', 'save_word', 'review_word', 'signup', 'return_d2', 'onboarding_hint_shown', 'onboarding_hint_dismissed'];

/** What people did last, opened only when asked for. */
export function EventLog({ events }: { events: readonly AnalyticsEventItem[] }) {
  const intl = useIntl();
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState('all');
  const shown = events.filter(({ eventName }) => filter === 'all' || eventName === filter);

  const who = ({ userId, anonymousId }: AnalyticsEventItem) => {
    if (userId) return intl.formatMessage({ id: 'admin.eventUser', defaultMessage: 'User {id}' }, { id: userId.slice(0, 8) });
    if (anonymousId) return intl.formatMessage({ id: 'admin.eventGuest', defaultMessage: 'Guest {id}' }, { id: anonymousId.slice(0, 10) });
    return intl.formatMessage({ id: 'admin.eventNobody', defaultMessage: 'Guest' });
  };

  return (
    <section className={styles.section} aria-labelledby="admin-events">
      <div className={styles.aside}>
        <h2 id="admin-events">{intl.formatMessage({ id: 'admin.events', defaultMessage: 'Latest events' })}</h2>
        <button type="button" className={base.textButton} aria-expanded={open} onClick={() => setOpen(value => !value)}>
          {open
            ? intl.formatMessage({ id: 'admin.eventsHide', defaultMessage: 'Hide' })
            : intl.formatMessage({ id: 'admin.eventsShow', defaultMessage: 'Show ({count, number})' }, { count: events.length })}
        </button>
        {open && (
          <div className={`${base.field} ${styles.select}`}>
            <select aria-label={intl.formatMessage({ id: 'admin.eventType', defaultMessage: 'Kind of event' })} value={filter} onChange={event => setFilter(event.target.value)}>
              <option value="all">{intl.formatMessage({ id: 'admin.eventsAll', defaultMessage: 'All events' })}</option>
              {EVENTS.map(name => <option key={name} value={name}>{name}</option>)}
            </select>
          </div>
        )}
      </div>
      {open && (shown.length ? (
        <ul className={styles.events}>
          {shown.map(event => (
            <li key={event.id}>
              <strong>{event.eventName}</strong>
              <span>{who(event)}</span>
              <time dateTime={event.createdAt}>{intl.formatDate(event.createdAt, { dateStyle: 'medium', timeStyle: 'medium' })}</time>
              {event.properties && Object.keys(event.properties).length > 0 && <code>{JSON.stringify(event.properties)}</code>}
            </li>
          ))}
        </ul>
      ) : <p className={styles.none}>{intl.formatMessage({ id: 'admin.eventsNone', defaultMessage: 'There are no such events among the latest ones.' })}</p>)}
    </section>
  );
}

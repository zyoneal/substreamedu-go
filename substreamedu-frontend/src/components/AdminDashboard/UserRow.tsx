import React, { useEffect, useRef, useState } from 'react';
import { useIntl } from 'react-intl';
import AdminService, { User, UserMediaStats, UserOverview } from '../../services/AdminService';
import base from '../GroupsPage/GroupsPage.module.css';
import styles from './AdminDashboard.module.css';

export type UserUpdate = { isPremium: boolean } | { role: string };

interface Props {
  user: User;
  /** The last change of this user was not saved. */
  failed: boolean;
  onUpdate: (id: string, change: UserUpdate) => Promise<void>;
}

/** One user. The numbers are asked for only when the row comes into view. */
export function UserRow({ user, failed, onUpdate }: Props) {
  const intl = useIntl();
  const row = useRef<HTMLLIElement>(null);
  const [stats, setStats] = useState<(UserOverview & UserMediaStats) | 'failed' | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let mounted = true;
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(({ isIntersecting }) => isIntersecting)) return;
      observer.disconnect();
      Promise.all([AdminService.getUserOverview(user.id), AdminService.getUserMediaStats(user.id)]).then(
        ([overview, media]) => { if (mounted) setStats({ ...overview, ...media }); },
        error => {
          console.error('Failed to fetch the numbers of a user:', error);
          if (mounted) setStats('failed');
        });
    }, { rootMargin: '50px' });
    if (row.current) observer.observe(row.current);
    return () => {
      mounted = false;
      observer.disconnect();
    };
  }, [user.id]);

  const change = async (update: UserUpdate) => {
    setSaving(true);
    await onUpdate(user.id, update);
    setSaving(false);
  };
  const show = (key: keyof UserOverview | keyof UserMediaStats) =>
    (stats === null ? '…' : stats === 'failed' ? '—' : intl.formatNumber(stats[key] ?? 0));

  return (
    <li ref={row} className={styles.user}>
      <p className={styles.who} data-private>
        <strong>{user.email}</strong>
        <small>{user.id}</small>
      </p>
      <dl className={styles.numbers}>
        <div><dt>{intl.formatMessage({ id: 'admin.words', defaultMessage: 'Words' })}</dt><dd>{show('wordCount')}</dd></div>
        <div><dt>{intl.formatMessage({ id: 'admin.collections', defaultMessage: 'Collections' })}</dt><dd>{show('resourceCount')}</dd></div>
        <div><dt>{intl.formatMessage({ id: 'admin.subtitles', defaultMessage: 'Subtitles' })}</dt><dd>{show('subtitleCount')}</dd></div>
        <div><dt>{intl.formatMessage({ id: 'admin.joined', defaultMessage: 'Joined' })}</dt><dd>{intl.formatDate(user.createdAt, { day: '2-digit', month: '2-digit', year: 'numeric' })}</dd></div>
      </dl>
      <div className={styles.rights}>
        <select value={user.role} disabled={saving} onChange={event => change({ role: event.target.value })}
          aria-label={intl.formatMessage({ id: 'admin.role', defaultMessage: 'Role of {email}' }, { email: user.email })}>
          <option value="USER">{intl.formatMessage({ id: 'admin.roleUser', defaultMessage: 'User' })}</option>
          <option value="SYSTEM_ADMIN">{intl.formatMessage({ id: 'admin.roleAdmin', defaultMessage: 'Admin' })}</option>
        </select>
        <label className={styles.premium}>
          <input type="checkbox" checked={user.isPremium} disabled={saving} onChange={event => change({ isPremium: event.target.checked })} />
          Premium
        </label>
      </div>
      {failed && <p className={base.alert} role="alert">{intl.formatMessage({ id: 'admin.updateFailed', defaultMessage: 'The change was not saved.' })}</p>}
    </li>
  );
}

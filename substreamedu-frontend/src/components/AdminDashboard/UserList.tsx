import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useIntl } from 'react-intl';
import AdminService, { User } from '../../services/AdminService';
import base from '../GroupsPage/GroupsPage.module.css';
import { pagesAround } from './admin.logic';
import { UserRow, UserUpdate } from './UserRow';
import styles from './AdminDashboard.module.css';

const LIMIT = 20;
const TOP = 10;
type Tab = 'all' | 'premium' | 'top';
interface TopUser { readonly user: User; readonly wordCount: number }

async function loadTop(): Promise<TopUser[]> {
  const top = await AdminService.getTopUsersByWords(TOP);
  const users = await Promise.all(top.map(({ userId, wordCount }) =>
    // A deleted account still has words: it is only left out.
    AdminService.getUserById(userId).then(user => ({ user, wordCount }), () => null)));
  return users.filter((item): item is TopUser => item !== null);
}

/** Everybody who signed up, those with Premium, or those with the most words. */
export function UserList() {
  const intl = useIntl();
  const [tab, setTab] = useState<Tab>('all');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState('created_at:DESC');
  const [page, setPage] = useState(0);
  const [users, setUsers] = useState<User[]>([]);
  const [total, setTotal] = useState(0);
  const [top, setTop] = useState<TopUser[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [failedId, setFailedId] = useState<string | null>(null);
  /** Only the answer to the last question is shown. */
  const asked = useRef(0);

  const load = useCallback(async () => {
    const question = ++asked.current;
    setStatus('loading');
    setFailedId(null);
    try {
      if (tab === 'top') {
        const best = await loadTop();
        if (question !== asked.current) return;
        setTop(best);
      } else {
        const [sortBy, order] = sort.split(':');
        const found = await AdminService.getUsers(LIMIT, page * LIMIT, query, tab === 'premium' || undefined, sortBy, order);
        if (question !== asked.current) return;
        setUsers(found.users ?? []);
        setTotal(found.total ?? 0);
      }
      setStatus('ready');
    } catch (error) {
      if (question !== asked.current) return;
      console.error('Failed to fetch users:', error);
      setStatus('failed');
    }
  }, [tab, sort, page, query]);
  useEffect(() => {
    load();
    return () => { asked.current += 1; };
  }, [load]);

  const update = async (id: string, change: UserUpdate) => {
    setFailedId(null);
    try {
      const updated = await AdminService.updateUser(id, change);
      setUsers(list => list.map(user => (user.id === id ? updated : user)));
    } catch (error) {
      console.error('Failed to update user:', error);
      setFailedId(id);
    }
  };

  const pages = Math.ceil(total / LIMIT);
  const tabs: readonly [Tab, string][] = [
    ['all', intl.formatMessage({ id: 'admin.tabAll', defaultMessage: 'All' })],
    ['premium', 'Premium'],
    ['top', intl.formatMessage({ id: 'admin.tabTop', defaultMessage: 'Most words' })],
  ];
  const wordsLabel = intl.formatMessage({ id: 'admin.words', defaultMessage: 'Words' });
  const isEmpty = (tab === 'top' ? top : users).length === 0;

  return (
    <section id="users" className={styles.section} aria-labelledby="admin-users">
      <div className={styles.aside}>
        <h2 id="admin-users">{intl.formatMessage({ id: 'admin.users', defaultMessage: 'Users' })}</h2>
        <div className={base.tabs}>
          {tabs.map(([id, name]) => (
            <button key={id} type="button" aria-pressed={tab === id} onClick={() => { setTab(id); setPage(0); }}>{name}</button>
          ))}
        </div>
        {tab !== 'top' && <>
          <div className={base.field}>
            <input type="search" value={query} autoComplete="off" onChange={event => { setQuery(event.target.value); setPage(0); }}
              aria-label={intl.formatMessage({ id: 'admin.search', defaultMessage: 'Search by email' })}
              placeholder={intl.formatMessage({ id: 'admin.search', defaultMessage: 'Search by email' })} />
          </div>
          <div className={`${base.field} ${styles.select}`}>
            <select aria-label={intl.formatMessage({ id: 'admin.sort', defaultMessage: 'Order' })} value={sort} onChange={event => { setSort(event.target.value); setPage(0); }}>
              <option value="created_at:DESC">{intl.formatMessage({ id: 'admin.sortNew', defaultMessage: 'Newest first' })}</option>
              <option value="created_at:ASC">{intl.formatMessage({ id: 'admin.sortOld', defaultMessage: 'Oldest first' })}</option>
              <option value="email:ASC">{intl.formatMessage({ id: 'admin.sortEmail', defaultMessage: 'Email, A to Z' })}</option>
            </select>
          </div>
          {status === 'ready' && <p role="status">{intl.formatMessage({ id: 'admin.found', defaultMessage: 'Found: {count, number}' }, { count: total })}</p>}
        </>}
      </div>

      <div className={styles.list} aria-busy={status === 'loading'}>
        {status === 'failed' ? (
          <div className={base.message} role="alert">
            <p className={styles.none}>{intl.formatMessage({ id: 'admin.usersFailed', defaultMessage: 'The users did not load.' })}</p>
            <button type="button" className={base.textButton} onClick={load}>{intl.formatMessage({ id: 'admin.again', defaultMessage: 'Try again' })}</button>
          </div>
        ) : isEmpty ? (
          <p className={status === 'loading' ? base.wait : styles.none} role="status">{status === 'loading'
            ? intl.formatMessage({ id: 'admin.usersLoading', defaultMessage: 'Loading users' })
            : intl.formatMessage({ id: 'admin.usersNone', defaultMessage: 'Nobody found' })}</p>
        ) : tab === 'top' ? (
          <ol className={styles.top} data-private>
            {top.map(({ user, wordCount }) => (
              <li key={user.id}><span>{user.email}</span><strong aria-label={`${wordsLabel}: ${intl.formatNumber(wordCount)}`}>{intl.formatNumber(wordCount)}</strong></li>
            ))}
          </ol>
        ) : <>
          <ul className={styles.users}>
            {users.map(user => <UserRow key={user.id} user={user} failed={failedId === user.id} onUpdate={update} />)}
          </ul>
          {pages > 1 && (
            <nav className={styles.pages} aria-label={intl.formatMessage({ id: 'admin.pages', defaultMessage: 'Pages' })}>
              {pagesAround(page, pages).map((number, place) => (number === null
                ? <span key={`gap${place}`} aria-hidden="true">…</span>
                : <button key={number} type="button" aria-current={number === page ? 'page' : undefined} onClick={() => setPage(number)}>{number + 1}</button>))}
            </nav>
          )}
        </>}
      </div>
    </section>
  );
}

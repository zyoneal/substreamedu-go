import React, { CSSProperties, useCallback, useEffect, useState } from 'react';
import { useIntl } from 'react-intl';
import AdminService, { AnalyticsSummary } from '../../services/AdminService';
import { usePixzenTheme } from '../HomePage/pixzen/usePixzenTheme';
import { useRoomHeader } from '../LearningPage/room/useRoomHeader';
import { ClassBench } from '../GroupsPage/ClassBench';
import base from '../GroupsPage/GroupsPage.module.css';
import { benchOfStep, FIGURES, percent, Step, stepsOf } from './admin.logic';
import { EventLog } from './EventLog';
import { UserList } from './UserList';
import styles from './AdminDashboard.module.css';

/** The numbers of the product and its users (Spec 213, DESIGN.md §12). */
const AdminDashboard: React.FC = () => {
  usePixzenTheme();
  useRoomHeader('memory');
  const intl = useIntl();
  const [analytics, setAnalytics] = useState<AnalyticsSummary | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');

  const load = useCallback(async () => {
    setStatus('loading');
    try {
      setAnalytics(await AdminService.getAnalytics());
      setStatus('ready');
    } catch (error) {
      console.error('Failed to fetch analytics:', error);
      setStatus('failed');
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const share = (rate: number | null | undefined) => (rate === null || rate === undefined || Number.isNaN(rate)
    ? intl.formatMessage({ id: 'admin.noData', defaultMessage: 'No data' })
    : intl.formatNumber(rate / 100, { style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1 }));

  const funnel = analytics?.funnel;
  const cohort = analytics?.cohort;

  const factsOf = ({ id, rate }: Step): string[] => {
    switch (id) {
      case 'visitors': return [
        intl.formatMessage({ id: 'admin.visitors', defaultMessage: 'Visitors' }),
        ...(cohort ? [intl.formatMessage({ id: 'admin.guests', defaultMessage: 'guests only: {count, number}' }, { count: cohort.guestOnlyVisitors })] : []),
      ];
      case 'player': return [
        intl.formatMessage({ id: 'admin.player', defaultMessage: 'Opened the player' }),
        intl.formatMessage({ id: 'admin.ofVisitors', defaultMessage: '{rate} of visitors' }, { rate: share(rate) }),
      ];
      case 'word': return [
        intl.formatMessage({ id: 'admin.word', defaultMessage: 'Chose a word' }),
        intl.formatMessage({ id: 'admin.ofPlayers', defaultMessage: '{rate} of viewers' }, { rate: share(rate) }),
      ];
      default: return [
        intl.formatMessage({ id: 'admin.saves', defaultMessage: 'Saved a word' }),
        cohort
          ? intl.formatMessage({ id: 'admin.saveResults', defaultMessage: 'saves: {ok, number}, failed: {failed, number}' }, { ok: cohort.saveConfirmed, failed: cohort.saveFailed })
          : intl.formatMessage({ id: 'admin.ofWords', defaultMessage: '{rate} of those who chose' }, { rate: share(rate) }),
      ];
    }
  };

  const rates = funnel && [
    { id: 'signups', value: intl.formatNumber(funnel.signups),
      name: intl.formatMessage({ id: 'admin.signups', defaultMessage: 'Signups' }),
      about: intl.formatMessage({ id: 'admin.signupsAbout', defaultMessage: 'Guests were asked to sign in before saving: {count, number}' }, { count: funnel.guestSavesAttempted }) },
    { id: 'visitorActivation', value: share(funnel.activationRate),
      name: intl.formatMessage({ id: 'admin.activation', defaultMessage: 'Visitor activation' }),
      about: intl.formatMessage({ id: 'admin.activationAbout', defaultMessage: 'All visitors who chose at least one word' }) },
    { id: 'registeredActivation', value: share(cohort?.activation24h?.rate ?? funnel.registeredActivationRate),
      name: intl.formatMessage({ id: 'admin.registered', defaultMessage: 'Registered activation' }),
      about: intl.formatMessage({ id: 'admin.registeredAbout', defaultMessage: 'Saved a word within 24 hours after signing up' }) },
    { id: 'fullCycle', value: share(cohort?.firstFullCycle7d?.rate ?? funnel.firstFullCycleRate),
      name: intl.formatMessage({ id: 'admin.cycle', defaultMessage: 'First full cycle' }),
      about: intl.formatMessage({ id: 'admin.cycleAbout', defaultMessage: 'Saved a word and reviewed it on a later day within 7 days' }) },
    ...([[1, cohort ? cohort.retentionD1.rate : percent(funnel.returnD2, funnel.signups)], [7, cohort?.retentionD7.rate], [30, cohort?.retentionD30.rate]] as const)
      .map(([day, rate]) => ({ id: `day${day}`, value: share(rate),
        name: intl.formatMessage({ id: 'admin.retention', defaultMessage: 'Came back on day {day}' }, { day }),
        about: day === 1 ? intl.formatMessage({ id: 'admin.retentionAbout', defaultMessage: 'Only learning counts, not just opening the site' }) : '' })),
    ...(cohort ? [{ id: 'recall', value: intl.formatNumber(cohort.weeklyActiveRecallUsers),
      name: intl.formatMessage({ id: 'admin.recall', defaultMessage: 'Reviewed words this week' }),
      about: intl.formatMessage({ id: 'admin.recallAbout', defaultMessage: 'Users, not words' }) }] : []),
  ];

  const again = (
    <button type="button" className={base.textButton} onClick={load} disabled={status === 'loading'}>
      {status === 'loading'
        ? intl.formatMessage({ id: 'admin.refreshing', defaultMessage: 'Refreshing' })
        : intl.formatMessage({ id: 'admin.refresh', defaultMessage: 'Refresh the numbers' })}
    </button>
  );

  return (
    <main className={`${base.page} ${styles.page}`}>
      <div className={styles.first}>
        <div className={`${base.panel} ${styles.panel}`}>
          <h1>{intl.formatMessage({ id: 'admin.title', defaultMessage: 'Admin panel' })}</h1>
          {funnel && <p className={base.legend}>
            {intl.formatMessage({ id: 'admin.legend', defaultMessage: '{count} figures are all visitors. Each bench shows how many of them came that far.' }, { count: FIGURES })}
          </p>}
          <div className={`${base.actions} ${styles.actions}`}>
            <a className={base.boxButton} href="#users">{intl.formatMessage({ id: 'admin.toUsers', defaultMessage: 'Go to users' })}</a>
            {funnel && again}
          </div>
          {funnel && status === 'failed' && <p className={base.alert} role="alert">{intl.formatMessage({ id: 'admin.statsFailed', defaultMessage: 'The numbers did not load.' })}</p>}
        </div>
        <div className={`${base.view} ${styles.view}`} style={{ '--n': 4, '--notes': 0, '--columns': FIGURES } as CSSProperties}>
          {funnel ? (
            <ul className={base.benches} aria-label={intl.formatMessage({ id: 'admin.funnel', defaultMessage: 'From a visit to a saved word' })}>
              {stepsOf(analytics).map((step, index) => (
                <ClassBench key={step.id} index={index} bench={benchOfStep(step, intl.formatNumber(step.count))} crowd={step.crowd} facts={factsOf(step)} />
              ))}
            </ul>
          ) : status === 'loading' ? (
            <p className={base.wait} role="status">{intl.formatMessage({ id: 'admin.statsLoading', defaultMessage: 'Loading the numbers' })}</p>
          ) : (
            <div className={base.message} role={status === 'failed' ? 'alert' : undefined}>
              <h2>{status === 'failed'
                ? intl.formatMessage({ id: 'admin.statsFailed', defaultMessage: 'The numbers did not load.' })
                : intl.formatMessage({ id: 'admin.statsEmpty', defaultMessage: 'No numbers yet. They appear once people use the site.' })}</h2>
              {again}
            </div>
          )}
        </div>
      </div>

      {rates && (
        <section className={styles.section} aria-labelledby="admin-rates">
          <div className={styles.aside}>
            <h2 id="admin-rates">{intl.formatMessage({ id: 'admin.rates', defaultMessage: 'Who stays' })}</h2>
            {analytics.formulaVersion && <p>
              {analytics.formulaVersion}
              {analytics.formulaCutoverAt && ` · ${intl.formatMessage({ id: 'admin.since', defaultMessage: 'since {date}' }, { date: analytics.formulaCutoverAt.slice(0, 10) })}`}
              {Boolean(analytics.legacyEventsExcluded) && ` · ${intl.formatMessage({ id: 'admin.excluded', defaultMessage: 'older events left out: {count, number}' }, { count: analytics.legacyEventsExcluded })}`}
            </p>}
          </div>
          <dl className={styles.rates}>
            {rates.map(({ id, name, about, value }) => (
              <div key={id}>
                <dt>{name}{about && <small>{about}</small>}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      <UserList />

      {analytics && <EventLog events={analytics.recentEvents ?? []} />}
    </main>
  );
};

export default AdminDashboard;

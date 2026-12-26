import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { FormattedMessage, useIntl } from 'react-intl';
import { ArrowRight, Share2 } from 'lucide-react';
import { formatTimestampSec } from '../../../utils/videoTimestampUtils';
import { usePhraseStage } from '../../PhraseStage/usePhraseStage';
import type { DashboardStats, DerivedDashboardMetrics } from '../dashboardUtils';
import { useRecall } from '../useRecall';
import { Homework } from './Homework';
import styles from '../css/DashboardPage.module.css';

const HEADER = 56;
// Stream pairs through the two reusable texture slots, independently of dictionary size.
const LOOK = { pairs: [], draggable: true, intro: 'gather' as const, world: 'open', openWorld: 'open' };

interface Props {
  stats: DashboardStats | null;
  loading: boolean;
  metrics: DerivedDashboardMetrics;
  retry: () => void;
  onShare: () => void;
}

/** The one next step: the heading says what it is, the button starts it. */
function NextStep({ loading, stats, metrics, retry }: Omit<Props, 'onShare'>) {
  const { isNewUser, isAllCaughtUp, heroVideoTargetUrl, latestRecentVideo, sessionCardsCount } = metrics;
  const hasVideo = heroVideoTargetUrl !== '/videos';
  const due = Boolean(stats) && !isNewUser && !isAllCaughtUp;
  const time = latestRecentVideo?.currentTime && latestRecentVideo.currentTime > 5 ? ' · ' + formatTimestampSec(latestRecentVideo.currentTime) : null;
  const video = hasVideo ? <FormattedMessage id="plan.resume" defaultMessage="Continue video" />
    : <FormattedMessage id="plan.video" defaultMessage="Choose a video" />;
  return <>
    <h1 id="today-title" aria-live="polite">
      {loading ? <FormattedMessage id="plan.title" defaultMessage="Today’s plan" />
        : !stats ? <FormattedMessage id="plan.unavailable" defaultMessage="Review queue unavailable" />
        : isNewUser ? <FormattedMessage id="plan.first" defaultMessage="Save your first phrase to start a review queue." />
        : isAllCaughtUp ? <FormattedMessage id="plan.empty" defaultMessage="No cards due" />
        : <FormattedMessage id="plan.review" defaultMessage="Review {count, plural, one {# card} other {# cards}}"
            values={{ count: sessionCardsCount }} />}
    </h1>
    <div className={styles.step}>
      {loading ? null
        : !stats ? <button type="button" className={styles.boxButton} onClick={retry}><FormattedMessage id="plan.retry" defaultMessage="Retry" /></button>
        : due ? <Link to="/learning" id="today-start" className={styles.boxButton} aria-labelledby="today-start today-title">
            <FormattedMessage id="today.start" defaultMessage="Start" /><ArrowRight size={22} aria-hidden="true" />
          </Link>
        : <Link to={heroVideoTargetUrl} className={styles.boxButton}>{video}<ArrowRight size={22} aria-hidden="true" /></Link>}
      {!loading && stats && !due && hasVideo && <p>{latestRecentVideo?.name}{time}</p>}
    </div>
    <div className={styles.plan}>
      <Homework />
      {(due || (!stats && !loading)) && (
        <Link className={styles.planRow} to={heroVideoTargetUrl}>
          <span>{hasVideo ? <><small>{video}{time}</small> <strong>{latestRecentVideo?.name}</strong></> : <strong>{video}</strong>}</span>
          <ArrowRight size={20} aria-hidden="true" />
        </Link>
      )}
    </div>
  </>;
}

function Streak({ stats, metrics, onShare }: Pick<Props, 'metrics' | 'onShare'> & { stats: DashboardStats }) {
  const intl = useIntl();
  const { streakDays } = stats;
  const monday = new Date();
  monday.setDate(monday.getDate() - metrics.currentDayIndex);
  return (
    <div className={styles.streak}>
      <p>
        {streakDays > 0 ? <><b>{streakDays}</b>{' '}
          <FormattedMessage id="dashboard.stats.streak" defaultMessage="day streak" values={{ count: streakDays }} /></>
          : <FormattedMessage id="dashboard.stats.startStreak" defaultMessage="Start a streak today" />}
      </p>
      <ol aria-label={intl.formatMessage({ id: 'dashboard.stats.weeklyConsistency', defaultMessage: 'Weekly consistency' })}>
        {metrics.weekActivity.map((active, i) => {
          const date = new Date(monday);
          date.setDate(monday.getDate() + i);
          return <li key={i} data-active={active} data-today={i === metrics.currentDayIndex}>{intl.formatDate(date, { weekday: 'narrow' })}</li>;
        })}
      </ol>
      {(streakDays > 0 || metrics.totalWords > 0) && (
        <button type="button" onClick={onShare} className={styles.share}
          aria-label={streakDays > 0 ? intl.formatMessage({ id: 'dashboard.stats.shareStreak', defaultMessage: 'Share streak' })
            : intl.formatMessage({ id: 'dashboard.stats.shareProgress', defaultMessage: 'Share progress' })}>
          <Share2 size={20} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

/** First screen: the plan for today and a sculpture carved from the learner's own phrases (Spec 197). */
export function TodayScene({ stats, loading, metrics, retry, onShare }: Props) {
  const intl = useIntl();
  const recall = useRecall(loading ? undefined : metrics.isNewUser, intl.locale);
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const cards = recall.state === 'ready' ? recall.cards : null;
  const card = cards?.[index];
  const { page, canvas, place, drawing, engine } = usePhraseStage(LOOK, revealed ? 1 : 0);
  const sequence = useRef(0);
  useEffect(() => {
    if (card) engine.current?.enter({ key: String(++sequence.current), pair: card.pair, world: 'open' });
  }, [card, engine]);
  // Before the paint: a later reset would undo a quick press on the new card.
  useLayoutEffect(() => { setIndex(0); setRevealed(false); }, [cards]);

  // The header takes the colour of the room while it stands over it (Header.module.css).
  useLayoutEffect(() => {
    const root = document.documentElement;
    const paint = () => { root.dataset.todayScene = page.current && page.current.getBoundingClientRect().bottom < HEADER ? 'past' : 'on'; };
    paint();
    window.addEventListener('scroll', paint, { passive: true });
    window.addEventListener('resize', paint);
    return () => {
      window.removeEventListener('scroll', paint);
      window.removeEventListener('resize', paint);
      delete root.dataset.todayScene;
    };
  }, [page]);

  const last = !cards || index >= cards.length - 1;
  const more = recall.state === 'ready' ? recall.more : undefined;
  const next = () => {
    setRevealed(false);
    if (last) more?.();
    else setIndex(index + 1);
  };

  return (
    <section ref={page} className={styles.today} aria-labelledby="today-title">
      <canvas ref={canvas} className={styles.canvas} data-ready={!!card && drawing === true} aria-hidden="true" />
      <div className={styles.first}>
        <div className={styles.panel}>
          <NextStep stats={stats} loading={loading} metrics={metrics} retry={retry} />
          {stats && <Streak stats={stats} metrics={metrics} onShare={onShare} />}
        </div>
        <div className={styles.recall} aria-busy={recall.state === 'loading'}>
          <div ref={place} className={styles.place} aria-hidden="true">
            {drawing === false && card && (
              <div className={styles.flat} data-turned={revealed}>
                {[card.pair.front, card.pair.side].map((lines, i) => <span key={i}>{lines[0]}<br />{lines[1]}</span>)}
              </div>
            )}
          </div>
          <div className={styles.caption}>
            {recall.state === 'failed' ? <>
              <p role="status"><FormattedMessage id="plan.failed" defaultMessage="Could not load a phrase" /></p>
              <button type="button" className={styles.lineButton} onClick={recall.retry}><FormattedMessage id="plan.retry" defaultMessage="Retry" /></button>
            </> : card && <>
              <p className={styles.prompt}>
                {recall.state === 'ready' && recall.example && <FormattedMessage id="plan.example" defaultMessage="Example · " />}
                <FormattedMessage id="plan.recall" defaultMessage="Recall the meaning" />
              </p>
              <p className={styles.phrase} data-turned={revealed} lang="en">{card.word}</p>
              <p className={styles.meaning} aria-live="polite">{revealed && card.answer}</p>
              {!revealed ? (
                <button type="button" className={styles.lineButton} onClick={() => setRevealed(true)}>
                  <FormattedMessage id="plan.show" defaultMessage="Show meaning" />
                </button>
              ) : last && !more ? (
                <button type="button" className={styles.lineButton} onClick={() => setRevealed(false)}>
                  <FormattedMessage id="today.back" defaultMessage="Turn back" />
                </button>
              ) : (
                <button type="button" className={styles.lineButton} onClick={next}>
                  <FormattedMessage id="today.next" defaultMessage="Next phrase" />
                </button>
              )}
            </>}
          </div>
        </div>
      </div>
    </section>
  );
}

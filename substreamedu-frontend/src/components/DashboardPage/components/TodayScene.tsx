import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { FormattedMessage, useIntl } from 'react-intl';
import { ArrowDown, ArrowRight, CalendarDays, CirclePlay, Flame, RotateCcw, Share2 } from 'lucide-react';
import { formatTimestampSec } from '../../../utils/videoTimestampUtils';
import { Button } from '../../ui/button';
import { LetterBlocks } from '../../LoadingPage/LetterBlocks';
import { flatWordLimit } from '../../PhraseStage/compose';
import { usePhraseStage } from '../../PhraseStage/usePhraseStage';
import type { DashboardStats, DerivedDashboardMetrics } from '../dashboardUtils';
import { useRecall } from '../useRecall';
import { Homework } from './Homework';
import styles from '../css/DashboardPage.module.css';

const HEADER = 56;
// Let the first phrase join the plan without holding up a lesson on a slow dictionary or GPU.
const PHRASE_GRACE_MS = 450;
// Stream pairs through the two reusable texture slots, independently of dictionary size.
const LOOK = { pairs: [], draggable: true, intro: 'gather' as const, world: 'open', openWorld: 'open' };

interface Props {
  stats: DashboardStats | null;
  loading: boolean;
  metrics: DerivedDashboardMetrics;
  retry: () => void;
  onShare: () => void;
  startedAt?: number;
  entered: boolean;
  onEnter: () => void;
}

/** The one next step: the heading says what it is, the button starts it. */
function NextStep({ loading, stats, metrics, retry }: Pick<Props, 'loading' | 'stats' | 'metrics' | 'retry'>) {
  const { isNewUser, isAllCaughtUp, heroVideoTargetUrl, latestRecentVideo, sessionCardsCount } = metrics;
  const intl = useIntl();
  const { sessionDueCards: review, sessionNewCards: fresh } = stats || {};
  const split = review !== undefined && fresh !== undefined && review > 0 && fresh > 0 && review + fresh === sessionCardsCount;
  const hasVideo = heroVideoTargetUrl !== '/videos';
  const due = Boolean(stats) && !isNewUser && !isAllCaughtUp;
  const time = latestRecentVideo?.currentTime && latestRecentVideo.currentTime > 5 ? ' · ' + formatTimestampSec(latestRecentVideo.currentTime) : null;
  const video = hasVideo ? <FormattedMessage id="plan.resume" defaultMessage="Continue video" />
    : <FormattedMessage id="plan.video" defaultMessage="Choose a video" />;
  return <>
    {!loading && <>
      <p className={styles.date}>
        <CalendarDays size={18} aria-hidden="true" />
        <span>{intl.formatDate(new Date(), { weekday: 'long', day: 'numeric', month: 'long' })}</span>
      </p>
      <h1 id="today-title" aria-live="polite">
        {!stats ? <FormattedMessage id="plan.unavailable" defaultMessage="Review queue unavailable" />
          : isNewUser ? <FormattedMessage id="today.save" defaultMessage="Save your first phrase" />
          : isAllCaughtUp && stats.nextLearningDue ? <FormattedMessage id="recall.break" defaultMessage="Time for a break" />
          : isAllCaughtUp ? <FormattedMessage id="plan.empty" defaultMessage="No cards due" />
          : <FormattedMessage id="plan.review" defaultMessage="Review {count, plural, one {# card} other {# cards}}"
              values={{ count: sessionCardsCount }} />}
      </h1>
      {isNewUser && <p className={styles.detail}>
        <FormattedMessage id="today.howToSave" defaultMessage="Choose a video, tap a word in the subtitles and save its translation." />
      </p>}
      {stats?.nextLearningDue && <p className={styles.detail}>
        <FormattedMessage id="recall.next" defaultMessage="Next review at {time}"
          values={{ time: intl.formatTime(new Date(stats.nextLearningDue), { hour: 'numeric', minute: '2-digit', second: '2-digit' }) }} />
      </p>}
      {!stats?.nextLearningDue && stats?.nextProductionDate && !split && <p className={styles.detail}>
        <FormattedMessage id="recall.reverse" defaultMessage="Reverse practice from {date}"
          values={{ date: intl.formatDate(new Date(stats.nextProductionDate + 'T12:00:00'), { month: 'short', day: 'numeric' }) }} />
      </p>}
      {due && split && !stats?.nextLearningDue && <p className={styles.detail}>
        <FormattedMessage id="today.breakdown" defaultMessage="{review, number} to review · {fresh, number} new" values={{ review, fresh }} />
      </p>}
      {stats && !due && hasVideo && !stats.nextLearningDue && !stats.nextProductionDate && <p className={styles.detail}>{latestRecentVideo?.name}{time}</p>}
    </>}
    <div className={styles.step}>
      {loading ? null : !stats ? (
        <Button className={styles.boxButton} onClick={retry}>
          <FormattedMessage id="plan.retry" defaultMessage="Retry" /><RotateCcw size={20} aria-hidden="true" />
        </Button>
      ) : due ? (
        <Button asChild className={styles.boxButton}>
          <Link to="/learning" id="today-start" aria-labelledby="today-start today-title">
            <FormattedMessage id="today.start" defaultMessage="Start" /><ArrowRight size={22} aria-hidden="true" />
          </Link>
        </Button>
      ) : (
        <Button asChild className={styles.boxButton}>
          <Link to={heroVideoTargetUrl}>{video}<ArrowRight size={22} aria-hidden="true" /></Link>
        </Button>
      )}
      <a href="#materials" className={styles.jump}>
        <FormattedMessage id="nav.Materials" defaultMessage="Materials" /><ArrowDown size={18} aria-hidden="true" />
      </a>
    </div>
    <div className={styles.plan} hidden={loading}>
      <Homework />
      {(due || (!stats && !loading)) && (
        <Link className={styles.planRow} to={heroVideoTargetUrl}>
          <CirclePlay size={22} aria-hidden="true" />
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
        {streakDays > 0 ? <><Flame size={22} aria-hidden="true" /><b>{streakDays}</b>{' '}
          <FormattedMessage id="dashboard.stats.streak" defaultMessage="day streak" values={{ count: streakDays }} /></>
          : <FormattedMessage id="dashboard.stats.startStreak" defaultMessage="Start a streak today" />}
      </p>
      <ol aria-label={intl.formatMessage({ id: 'dashboard.stats.weeklyConsistency', defaultMessage: 'Weekly consistency' })}>
        {metrics.weekActivity.map((active, i) => {
          const date = new Date(monday);
          date.setDate(monday.getDate() + i);
          const day = intl.formatDate(date, { weekday: 'long', month: 'short', day: 'numeric' });
          const label = active ? intl.formatMessage({ id: 'today.activity', defaultMessage: '{day}, reviewed' }, { day }) : day;
          return <li key={i} data-active={active} aria-label={label} title={label}
            aria-current={i === metrics.currentDayIndex ? 'date' : undefined}>
            {intl.formatDate(date, { weekday: 'short' }).replace(/\.$/, '')}
          </li>;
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
export function TodayScene({ stats, loading, metrics, retry, onShare, startedAt, entered, onEnter }: Props) {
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
    const paint = () => { root.dataset.todayScene = page.current && page.current.getBoundingClientRect().bottom <= HEADER ? 'past' : 'on'; };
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
  const pending = recall.state === 'loading';
  const waiting = !entered || loading;
  const preparing = !!stats && (pending || (!!card && drawing === null));
  useLayoutEffect(() => {
    if (entered || loading) return;
    if (!preparing) return onEnter();
    const timer = window.setTimeout(onEnter, PHRASE_GRACE_MS);
    return () => window.clearTimeout(timer);
  }, [entered, loading, preparing, onEnter]);

  const phraseLoading = pending ? intl.formatMessage({ id: 'today.loading', defaultMessage: 'Loading a phrase…' }) : undefined;
  const more = recall.state === 'ready' ? recall.more : undefined;
  const advance = () => {
    if (pending) return;
    if (recall.state === 'failed') return recall.retry();
    if (!revealed) return setRevealed(true);
    setRevealed(false);
    if (last) more?.();
    else setIndex(index + 1);
  };

  return (
    <section ref={page} className={styles.today} data-opening={waiting} aria-labelledby={waiting ? undefined : 'today-title'}>
      {waiting && (
        <div className={styles.entrance} role="status" aria-label={intl.formatMessage({ id: 'common.loadingLabel', defaultMessage: 'Loading' })}>
          <LetterBlocks startedAt={startedAt} />
        </div>
      )}
      <canvas ref={canvas} className={styles.canvas} data-ready={!waiting && !!card && drawing === true} aria-hidden="true" />
      <div className={styles.first}>
        <div className={styles.panel}>
          <NextStep stats={stats} loading={waiting} metrics={metrics} retry={retry} />
          {!waiting && stats && <Streak stats={stats} metrics={metrics} onShare={onShare} />}
        </div>
        <div className={styles.recall} aria-busy={pending} data-empty={!card} hidden={waiting}>
          <div ref={place} className={styles.place} aria-hidden="true">
            {drawing === false && card && (
              <div className={styles.flat} data-turned={revealed}>
                {[card.pair.front, card.pair.side].map((lines, i) => (
                  <span key={i} style={{ fontSize: `min(1em, ${flatWordLimit(lines.join(' '))}cqw)` }}>
                    {lines[0]}<br />{lines[1]}
                  </span>
                ))}
              </div>
            )}
          </div>
          {!waiting && <div className={styles.caption}>
            {pending && <span className="sr-only" role="status" aria-label={phraseLoading} />}
            <div id="recall-text" aria-live="polite" aria-atomic="true">
              {recall.state === 'failed' ? (
                <p><FormattedMessage id="plan.failed" defaultMessage="Could not load a phrase" /></p>
              ) : card && <>
                <p className={styles.prompt}>
                  {recall.state === 'ready' && recall.example && <FormattedMessage id="plan.example" defaultMessage="Example · " />}
                  {revealed ? <span lang="en">{card.word}</span>
                    : <FormattedMessage id="plan.recall" defaultMessage="Recall the meaning" />}
                </p>
                <p className={styles.phrase} lang={revealed ? undefined : 'en'}>{revealed ? card.answer : card.word}</p>
              </>}
            </div>
            <Button type="button" variant="outline" className={styles.lineButton}
              aria-label={phraseLoading} aria-describedby="recall-text" aria-disabled={pending} tabIndex={pending ? -1 : 0} onClick={advance}>
              {pending ? <LetterBlocks small />
                : recall.state === 'failed' ? <FormattedMessage id="plan.retry" defaultMessage="Retry" />
                : !revealed ? <FormattedMessage id="plan.show" defaultMessage="Show meaning" />
                : last && !more ? <FormattedMessage id="today.back" defaultMessage="Turn back" />
                : <FormattedMessage id="today.next" defaultMessage="Next phrase" />}
              {!pending && (revealed && (!last || more)
                ? <ArrowRight size={18} aria-hidden="true" /> : <RotateCcw size={18} aria-hidden="true" />)}
            </Button>
          </div>}
        </div>
      </div>
    </section>
  );
}

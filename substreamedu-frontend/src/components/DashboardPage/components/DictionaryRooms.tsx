import React from 'react';
import { Link } from 'react-router-dom';
import { FormattedMessage, useIntl } from 'react-intl';
import { ArrowRight } from 'lucide-react';
import { buildCity } from '../city.logic';
import type { DashboardStats, DerivedDashboardMetrics } from '../dashboardUtils';
import { WordCity } from './WordCity';
import styles from '../css/DashboardPage.module.css';

interface Props { stats: DashboardStats; metrics: DerivedDashboardMetrics }

function Forecast({ counts }: { counts: readonly number[] }) {
  const intl = useIntl();
  const most = Math.max(...counts);
  const days = counts.map((count, i) => {
    const date = new Date();
    date.setDate(date.getDate() + i);
    return { count, name: intl.formatDate(date, { weekday: 'short' }) };
  });
  const label = intl.formatMessage({ id: 'dashboard.stats.sevenDayForecast', defaultMessage: '7-day FSRS review forecast' });
  return (
    <section className={styles.forecast}>
      <h2><FormattedMessage id="dashboard.stats.sevenDayLoad" defaultMessage="7-day load" /></h2>
      <p className={styles.total}>
        <FormattedMessage id="today.total" defaultMessage="{count, number} in total"
          values={{ count: counts.reduce((sum, count) => sum + count, 0) }} />
      </p>
      <div className={styles.bars} role="img" aria-label={`${label}: ${days.map(day => `${day.name} ${day.count}`).join(', ')}`}>
        {days.map(({ count, name }, i) => (
          <div key={name} aria-hidden="true">
            <div className={styles.bar} data-today={i === 0} style={{ height: `${count / most * 100}%` }}><b>{count}</b></div>
            <span>{name}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

export function DictionaryRooms({ stats, metrics }: Props) {
  const intl = useIntl();
  const { totalWords, learningWords, upcomingDue } = metrics;
  const words = {
    mastered: Math.max(0, totalWords - learningWords - stats.newWords), learning: learningWords, new: stats.newWords,
  };
  const { wordsPerBlock } = buildCity(words);
  const legend = [
    ['mastered', words.mastered, intl.formatMessage({ id: 'dashboard.stats.mastered', defaultMessage: 'Mastered' })],
    ['learning', words.learning, intl.formatMessage({ id: 'dashboard.stats.learning', defaultMessage: 'in progress' })],
    ['new', words.new, intl.formatMessage({ id: 'dashboard.stats.new', defaultMessage: 'New' })],
  ] as const;
  return (
    <div className={styles.dictionary}>
      <section className={styles.words}>
        <div className={styles.wordsText}>
          <h2>
            <span className={styles.count}>{intl.formatNumber(totalWords)}</span>{' '}
            <FormattedMessage id="dashboard.stats.totalWords" defaultMessage="total words" values={{ count: totalWords }} />
          </h2>
          <ul>
            {legend.map(([kind, count, name]) => (
              <li key={kind} data-kind={kind}><b>{intl.formatNumber(count)}</b> <span>{name}</span></li>
            ))}
          </ul>
          <Link to="/dictionary" className={styles.boxButton}>
            <FormattedMessage id="nav.Dictionary" defaultMessage="Dictionary" /><ArrowRight size={20} aria-hidden="true" />
          </Link>
          {wordsPerBlock > 1 && (
            <p><FormattedMessage id="today.cityScale" defaultMessage="Each building stands for {count} words" values={{ count: wordsPerBlock }} /></p>
          )}
        </div>
        <WordCity words={words} />
      </section>
      {upcomingDue.slice(1).some(count => count > 0) && <Forecast counts={upcomingDue} />}
      {stats.recognition && stats.production && (stats.recognition.started > 0 || stats.production.started > 0) && (
        <section className={styles.progress}>
          <h2><FormattedMessage id="recall.progress" defaultMessage="Recall in both directions" /></h2>
          <table>
            <thead><tr>
              <th scope="col"><FormattedMessage id="recall.skill" defaultMessage="Skill" /></th>
              <th scope="col"><FormattedMessage id="recall.learned" defaultMessage="Mastered / started" /></th>
              <th scope="col"><FormattedMessage id="recall.day" defaultMessage="Day {day}" values={{ day: 7 }} /></th>
              <th scope="col"><FormattedMessage id="recall.day" defaultMessage="Day {day}" values={{ day: 30 }} /></th>
            </tr></thead>
            <tbody>{(['recognition', 'production'] as const).map(key => {
              const progress = stats[key]!;
              return <tr key={key}>
                <th scope="row">{key === 'recognition'
                  ? <FormattedMessage id="recall.meaning" defaultMessage="Know the meaning" />
                  : <FormattedMessage id="recall.word" defaultMessage="Recall the word" />}</th>
                <td>{progress.mastered} / {progress.started}</td>
                {[progress.day7, progress.day30].map((sample, i) =>
                  <td key={i}>{sample.attempts ? sample.correct + ' / ' + sample.attempts : '—'}</td>)}
              </tr>;
            })}</tbody>
          </table>
          <p><FormattedMessage id="recall.caption" defaultMessage="Day 7 and 30 show first-try successes out of checks taken that day. A dash means no checks yet." /></p>
        </section>
      )}
    </div>
  );
}

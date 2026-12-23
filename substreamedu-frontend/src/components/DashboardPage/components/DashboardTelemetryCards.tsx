import React from 'react';
import { Link } from 'react-router-dom';
import { FormattedMessage, useIntl } from 'react-intl';
import { motion } from 'framer-motion';
import {
    Share2,
    ArrowRight,
    BookOpen,
    Check,
} from 'lucide-react';
import { VectorFlameIcon } from './StreakShareModal';
import { DueForecastChart } from '../../ui/DueForecastChart';
import { StorageMeter } from '../../ui/StorageMeter';
import {
    DashboardStats,
    DerivedDashboardMetrics,
    dashboardItemVariants,
} from '../dashboardUtils';
import styles from '../css/DashboardPage.module.css';

const MotionLink = typeof motion.create === 'function' ? motion.create(Link) : motion(Link);

interface DashboardTelemetryCardsProps {
    stats: DashboardStats | null;
    statsLoading: boolean;
    metrics: DerivedDashboardMetrics;
    onOpenStreakModal: () => void;
}

export const DashboardTelemetryCards: React.FC<DashboardTelemetryCardsProps> = ({
    stats,
    statsLoading,
    metrics,
    onOpenStreakModal,
}) => {
    const intl = useIntl();
    const {
        currentDayIndex,
        totalWords,
        learningWords,
        isNewUser,
        weekActivity,
        upcomingDue,
    } = metrics;

    const showForecast = !statsLoading && !isNewUser && upcomingDue.slice(1).some(n => n > 0);
    const today = new Date();
    const streakDays = stats?.streakDays ?? 0;

    const hasStreak = streakDays > 0;
    const canShare = !statsLoading && (hasStreak || totalWords > 0);
    const shareProgress = intl.formatMessage({ id: 'dashboard.stats.shareProgress', defaultMessage: 'Share progress' });

    const streakContent = (
        <>
            <div className={styles.streakTop}>
                <div className={styles.streakNumberRow}>
                    <VectorFlameIcon theme="solar" size={20} />
                    {statsLoading ? (
                        <span className={styles.metricValueLoading}>–</span>
                    ) : hasStreak ? (
                        <>
                            <span className={styles.metricValue}>{streakDays}</span>
                            <span className={styles.metricLabel}>
                                <FormattedMessage id="dashboard.stats.streak" defaultMessage="day streak" values={{ count: streakDays }} />
                            </span>
                        </>
                    ) : (
                        <span className={styles.zeroStateHeading}>
                            <FormattedMessage id="dashboard.stats.startStreak" defaultMessage="Start a streak today" />
                        </span>
                    )}
                </div>
                {canShare && hasStreak && (
                    <span className={styles.shareAction}>
                        <Share2 size={13} strokeWidth={1.75} aria-hidden="true" />
                        <FormattedMessage id="dashboard.stats.share" defaultMessage="Share" />
                    </span>
                )}
            </div>

            <div
                className={styles.streakWeekRow}
                role="group"
                aria-label={intl.formatMessage({
                    id: 'dashboard.stats.weeklyConsistency',
                    defaultMessage: 'Weekly consistency',
                })}
            >
                {weekActivity.map((isActive, idx) => {
                    const isToday = idx === currentDayIndex;
                    const date = new Date(today);
                    date.setDate(today.getDate() - currentDayIndex + idx);
                    return (
                        <div
                            key={idx}
                            className={styles.weekDayCol}
                            data-active={isActive}
                            data-today={isToday}
                        >
                            <span
                                className={`${styles.weekDayLetter} ${
                                    isToday ? styles.weekDayLetterToday : ''
                                }`}
                            >
                                {intl.formatDate(date, { weekday: 'narrow' })}
                            </span>
                            <div
                                className={`${styles.weekDot} ${
                                    isActive ? styles.weekDotActive : ''
                                } ${isToday && !isActive ? styles.weekDotToday : ''}`}
                            >
                                {isActive && <Check size={10} strokeWidth={3} />}
                            </div>
                        </div>
                    );
                })}
            </div>
        </>
    );

    return (
        <>
            {showForecast && (
                <motion.div className={`${styles.bentoCard} ${styles.forecast}`} variants={dashboardItemVariants}>
                    <DueForecastChart
                        counts={upcomingDue}
                        locale={intl.locale}
                        hideTodayValue={upcomingDue[0] === metrics.sessionCardsCount}
                        formatTotal={count => intl.formatMessage(
                            { id: 'dashboard.stats.forecastTotal', defaultMessage: '{count} total' }, { count }
                        )}
                        caption={intl.formatMessage({ id: 'dashboard.stats.sevenDayLoad', defaultMessage: '7-day load' })}
                        ariaLabel={intl.formatMessage({
                            id: 'dashboard.stats.sevenDayForecast', defaultMessage: '7-day FSRS review forecast',
                        })}
                    />
                </motion.div>
            )}

            <MotionLink
                to={isNewUser ? '/videos' : '/dictionary'}
                className={`${styles.bentoCard} ${styles.cardVault}`}
                variants={dashboardItemVariants}
                aria-busy={statsLoading}
            >
                <div className={styles.metricTopGroup}>
                    {isNewUser ? (
                        <>
                            <span className={styles.zeroStateHeading}>
                                <FormattedMessage
                                    id="dashboard.zeroState.vaultTitle"
                                    defaultMessage="Your Vault is Empty"
                                />
                            </span>
                            <span className={styles.metricSubtext}>
                                <FormattedMessage
                                    id="dashboard.zeroState.vaultSubtitle"
                                    defaultMessage="Collect words from subtitles"
                                />
                            </span>
                        </>
                    ) : (
                        <>
                            <div className={styles.metricRow}>
                                <span
                                    className={`${styles.metricValue} ${
                                        statsLoading ? styles.metricValueLoading : ''
                                    }`}
                                >
                                    {statsLoading ? '–' : totalWords}
                                </span>
                                <span className={styles.metricLabel}>
                                    <FormattedMessage id="dashboard.stats.totalWords" defaultMessage="total words" values={{ count: totalWords }} />
                                </span>
                            </div>
                            <span className={styles.metricSubtext}>
                                {statsLoading ? '–' : learningWords}{' '}
                                <FormattedMessage id="dashboard.stats.learning" defaultMessage="in progress" />
                            </span>
                            {!statsLoading && totalWords > 0 && (
                                <StorageMeter
                                    compact
                                    showLegend={false}
                                    total={totalWords}
                                    ariaLabel={intl.formatMessage({ id: 'dashboard.stats.breakdown', defaultMessage: 'Vocabulary mastery breakdown' })}
                                    segments={[
                                        {
                                            id: 'mastered',
                                            label: intl.formatMessage({ id: 'dashboard.stats.mastered', defaultMessage: 'Mastered' }),
                                            value: Math.max(0, totalWords - learningWords - (stats?.newWords ?? 0)),
                                            tone: 'mastered',
                                        },
                                        {
                                            id: 'learning',
                                            label: intl.formatMessage({ id: 'dashboard.stats.learning', defaultMessage: 'In progress' }),
                                            value: learningWords,
                                            tone: 'learning',
                                        },
                                        {
                                            id: 'new',
                                            label: intl.formatMessage({ id: 'dashboard.stats.new', defaultMessage: 'New' }),
                                            value: stats?.newWords ?? 0,
                                            tone: 'new',
                                        },
                                    ]}
                                />
                            )}
                        </>
                    )}
                </div>

                <div className={styles.metricFooter}>
                    <span className={styles.metricFooterTitle}>
                        <BookOpen size={14} strokeWidth={1.75} aria-hidden="true" />
                        <FormattedMessage id="nav.Dictionary" defaultMessage="Dictionary" />
                    </span>
                    <ArrowRight size={15} strokeWidth={1.75} className={styles.quietChevron} aria-hidden="true" />
                </div>
            </MotionLink>

            {canShare && hasStreak ? (
                <motion.button
                    type="button"
                    className={`${styles.bentoCard} ${styles.cardStreak}`}
                    variants={dashboardItemVariants}
                    onClick={onOpenStreakModal}
                    onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            onOpenStreakModal();
                        }
                    }}
                    aria-busy={statsLoading}
                    aria-label={intl.formatMessage({ id: 'dashboard.stats.shareStreak', defaultMessage: 'Share streak' })}
                >
                    {streakContent}
                </motion.button>
            ) : (
                <motion.div
                    className={`${styles.bentoCard} ${styles.cardStreak} ${styles.cardStreakDisabled}`}
                    variants={dashboardItemVariants}
                    aria-busy={statsLoading}
                >
                    {streakContent}
                    {canShare && (
                        <button type="button" className={styles.progressShare} onClick={onOpenStreakModal}>
                            <Share2 size={14} aria-hidden="true" />
                            {shareProgress}
                        </button>
                    )}
                </motion.div>
            )}
        </>
    );
};

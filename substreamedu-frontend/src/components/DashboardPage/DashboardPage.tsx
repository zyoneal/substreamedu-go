import React from 'react';
import { useIntl } from 'react-intl';
import { motion } from 'framer-motion';
import { DailyPlan } from './components/DailyPlan';

import { usePixzenTheme } from '../HomePage/pixzen/usePixzenTheme';
import { StreakShareModal } from './components/StreakShareModal';
import { WelcomeModal } from './components/WelcomeModal';
import { DashboardFormatCards } from './components/DashboardFormatCards';
import { DashboardTelemetryCards } from './components/DashboardTelemetryCards';
import { useDashboardData } from './useDashboardData';
import {
    dashboardContainerVariants,
    dashboardItemVariants,
} from './dashboardUtils';
import styles from './css/DashboardPage.module.css';

const DashboardPage: React.FC = () => {
    usePixzenTheme();
    const intl = useIntl();
    const {
        stats,
        statsLoading,
        retryStats,
        metrics,
        isStreakModalOpen,
        openStreakModal,
        closeStreakModal,
        isWelcomeModalOpen,
        closeWelcomeModal,
    } = useDashboardData();

    return (
        <motion.div
            className={styles.dashboardContainer}
            initial="hidden"
            animate="visible"
            variants={dashboardContainerVariants}
        >
            <div className="pixzenGrain" aria-hidden="true" />
            <div className={styles.contentWrapper}>
                <motion.header className={styles.headerSection} variants={dashboardItemVariants}>
                    <h1 className={styles.pageTitle}>
                        {intl.formatMessage({ id: 'plan.title', defaultMessage: 'Today’s plan' })}
                    </h1>
                </motion.header>
                <DailyPlan metrics={metrics} loading={statsLoading} unavailable={!stats} retry={retryStats} />

                <motion.div className={styles.bentoGrid} variants={dashboardContainerVariants}>
                    {(stats || statsLoading) && <DashboardTelemetryCards
                        stats={stats}
                        statsLoading={statsLoading}
                        metrics={metrics}
                        onOpenStreakModal={openStreakModal}
                    />}
                    <DashboardFormatCards
                        latestRecentVideo={metrics.latestRecentVideo}
                        heroVideoTargetUrl={metrics.heroVideoTargetUrl}
                    />
                </motion.div>
            </div>

            {!statsLoading && stats && (
                <StreakShareModal
                    isOpen={isStreakModalOpen}
                    onClose={closeStreakModal}
                    streakDays={stats.streakDays}
                    totalWords={stats.totalWords}
                    learningWords={stats.learningWords}
                    dueToday={stats.dueToday}
                    sessionCards={stats.sessionCards}
                    reviewedToday={stats.reviewedToday}
                    weekDays={stats.weekDays}
                />
            )}

            <WelcomeModal
                isOpen={isWelcomeModalOpen}
                onClose={closeWelcomeModal}
            />
        </motion.div>
    );
};

export default DashboardPage;

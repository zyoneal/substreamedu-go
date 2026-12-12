import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useIntl } from 'react-intl';
import { motion } from 'framer-motion';
import { ArrowRight, BookOpen } from 'lucide-react';

import { usePixzenTheme } from '../HomePage/pixzen/usePixzenTheme';
import { StreakShareModal } from './components/StreakShareModal';
import { WelcomeModal } from './components/WelcomeModal';
import { DashboardFormatCards } from './components/DashboardFormatCards';
import { DashboardTelemetryCards } from './components/DashboardTelemetryCards';
import { useDashboardData } from './useDashboardData';
import { AssignmentItem, GroupService } from '../../services/GroupService';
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
        metrics,
        isStreakModalOpen,
        openStreakModal,
        closeStreakModal,
        isWelcomeModalOpen,
        closeWelcomeModal,
    } = useDashboardData();

    const [pendingAssignments, setPendingAssignments] = useState<AssignmentItem[]>([]);

    useEffect(() => {
        let mounted = true;
        GroupService.listMyAssignments()
            .then((list) => {
                if (mounted) setPendingAssignments(list);
            })
            .catch(() => {
                // Ignore if unauthenticated or no group memberships.
            });
        return () => {
            mounted = false;
        };
    }, []);

    const nextHomework = pendingAssignments[0] || null;

    const headerTitle = metrics.isNewUser
        ? intl.formatMessage({ id: 'dashboard.today.start', defaultMessage: 'Start learning' })
        : metrics.isAllCaughtUp
            ? intl.formatMessage({ id: 'dashboard.today.caughtUp', defaultMessage: 'Caught up for today' })
            : intl.formatMessage({ id: 'dashboard.today.title', defaultMessage: "Today's practice" });

    const headerSubtitle = metrics.isNewUser
        ? intl.formatMessage({
              id: 'dashboard.today.newSubtitle',
              defaultMessage: 'Open a video, song, or book to highlight and save your first phrases.',
          })
        : metrics.isAllCaughtUp
            ? intl.formatMessage(
                  {
                      id: 'dashboard.today.caughtUpSubtitle',
                      defaultMessage: '{total} words saved in your dictionary.',
                  },
                  { total: metrics.totalWords }
              )
            : intl.formatMessage(
                  {
                      id: 'dashboard.today.dueSubtitle',
                      defaultMessage: '{count} cards ready for FSRS review today.',
                  },
                  { count: metrics.sessionCardsCount }
              );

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
                    <h1 className={styles.pageTitle}>{headerTitle}</h1>
                    {!statsLoading && <p className={styles.pageSubtitle}>{headerSubtitle}</p>}
                </motion.header>

                {nextHomework && (
                    <Link
                        to={`/lesson/${nextHomework.shareToken}?assignmentId=${nextHomework.id}`}
                        className={styles.homeworkBanner}
                    >
                        <div className={styles.homeworkBannerLeft}>
                            <BookOpen size={18} strokeWidth={1.75} className={styles.rowIconAccent} aria-hidden="true" />
                            <div className={styles.telegramTextGroup}>
                                <span className={styles.homeworkBannerTitle}>
                                    Homework due: {nextHomework.title}
                                </span>
                                <span className={styles.cardDescription}>
                                    {nextHomework.groupName}
                                    {pendingAssignments.length > 1
                                        ? ` (+${pendingAssignments.length - 1} more pending)`
                                        : ''}
                                </span>
                            </div>
                        </div>
                        <span className={styles.inlineAction}>
                            Open homework
                            <ArrowRight size={15} strokeWidth={1.75} aria-hidden="true" />
                        </span>
                    </Link>
                )}

                <motion.div className={styles.bentoGrid} variants={dashboardContainerVariants}>
                    <DashboardTelemetryCards
                        stats={stats}
                        statsLoading={statsLoading}
                        metrics={metrics}
                        onOpenStreakModal={openStreakModal}
                    />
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

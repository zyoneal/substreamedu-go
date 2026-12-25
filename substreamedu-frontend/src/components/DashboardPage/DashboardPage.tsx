import React from 'react';
import { usePixzenTheme } from '../HomePage/pixzen/usePixzenTheme';
import { StreakShareModal } from './components/StreakShareModal';
import { WelcomeModal } from './components/WelcomeModal';
import { TodayScene } from './components/TodayScene';
import { DictionaryRooms } from './components/DictionaryRooms';
import { Classes, MaterialRooms } from './components/MaterialRooms';
import { useDashboardData } from './useDashboardData';
import styles from './css/DashboardPage.module.css';

const DashboardPage: React.FC = () => {
    usePixzenTheme();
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
        <div className={styles.page}>
            <TodayScene stats={stats} loading={statsLoading} metrics={metrics} retry={retryStats} onShare={openStreakModal} />
            <MaterialRooms />
            {stats && metrics.totalWords > 0 && <DictionaryRooms stats={stats} metrics={metrics} />}
            <Classes />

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
        </div>
    );
};

export default DashboardPage;

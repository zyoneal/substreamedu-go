import { useState, useEffect, useCallback, useMemo } from 'react';
import { DictionaryService } from '../../services/DictionaryService';
import { savedDeck } from '../LearningPage/hooks/savedSession';
import { useRecentVideos } from '../../hooks/useRecentVideos';
import {
    DashboardStats,
    DerivedDashboardMetrics,
    deriveDashboardMetrics,
    withOpenSession,
} from './dashboardUtils';

const ONBOARDING_MODAL_STORAGE_KEY = 'hasSeenOnboardingModal';

export interface UseDashboardDataResult {
    stats: DashboardStats | null;
    statsLoading: boolean;
    retryStats: () => void;
    metrics: DerivedDashboardMetrics;
    isStreakModalOpen: boolean;
    openStreakModal: () => void;
    closeStreakModal: () => void;
    isWelcomeModalOpen: boolean;
    closeWelcomeModal: () => void;
}

export const useDashboardData = (): UseDashboardDataResult => {
    const [attempt, setAttempt] = useState(0);
    const [stats, setStats] = useState<DashboardStats | null>(null);
    const [statsLoading, setStatsLoading] = useState(true);
    const [isStreakModalOpen, setIsStreakModalOpen] = useState(false);
    const [isWelcomeModalOpen, setIsWelcomeModalOpen] = useState(false);
    const [recentVideos] = useRecentVideos();

    useEffect(() => {
        let isMounted = true;
        const loadStats = async () => {
            try {
                const [data, deck] = await Promise.all([
                    DictionaryService.fetchDashboardStats(),
                    // Without it the plan falls back to the count of the server.
                    savedDeck().catch(() => null),
                ]);
                if (isMounted) {
                    setStats(withOpenSession(data, deck));
                    setStatsLoading(false);
                }
            } catch {
                if (isMounted) {
                    setStatsLoading(false);
                }
            }
        };
        loadStats();
        return () => {
            isMounted = false;
        };
    }, [attempt]);

    useEffect(() => {
        if (!statsLoading && stats?.totalWords === 0) {
            try {
                if (!localStorage.getItem(ONBOARDING_MODAL_STORAGE_KEY)) setIsWelcomeModalOpen(true);
            } catch {
                // Keep the plan usable when the browser disables local storage.
            }
        }
    }, [stats, statsLoading]);

    // Refresh in place at the next short step or local midnight.
    useEffect(() => {
        if (!stats) return;
        const midnight = new Date();
        midnight.setHours(24, 0, 0, 0);
        const next = stats.nextLearningDue ? Date.parse(stats.nextLearningDue) : Infinity;
        const delay = Math.min(midnight.getTime(), next) - Date.now();
        const timer = window.setTimeout(() => setAttempt(value => value + 1), Math.max(1000, delay + 250));
        return () => window.clearTimeout(timer);
    }, [stats]);

    const metrics = useMemo(
        () => deriveDashboardMetrics(stats, statsLoading, recentVideos),
        [stats, statsLoading, recentVideos]
    );

    const openStreakModal = useCallback(() => {
        if (!metrics.isNewUser) {
            setIsStreakModalOpen(true);
        }
    }, [metrics.isNewUser]);

    const closeStreakModal = useCallback(() => {
        setIsStreakModalOpen(false);
    }, []);

    const closeWelcomeModal = useCallback(() => {
        setIsWelcomeModalOpen(false);
        try {
            localStorage.setItem(ONBOARDING_MODAL_STORAGE_KEY, 'true');
        } catch {
            // The current session can still dismiss the welcome dialog.
        }
    }, []);

    return {
        stats,
        statsLoading,
        retryStats: () => { setStatsLoading(true); setAttempt(value => value + 1); },
        metrics,
        isStreakModalOpen,
        openStreakModal,
        closeStreakModal,
        isWelcomeModalOpen,
        closeWelcomeModal,
    };
};

import type { AssignmentItem } from '../../services/GroupService';
import { Variants } from 'framer-motion';
import { RecentVideo } from '../../hooks/useRecentVideos';

export interface DashboardStats {
    totalWords: number;
    newWords: number;
    learningWords: number;
    dueToday: number;
    sessionCards?: number;
    sessionDueCards?: number;
    sessionNewCards?: number;
    sessionNewWords?: number;
    streakDays: number;
    reviewedToday?: boolean;
    weekDays?: boolean[];
    upcomingDue?: number[];
}

export interface DerivedDashboardMetrics {
    currentDayIndex: number;
    reviewedToday: boolean;
    activeStreakCount: number;
    latestRecentVideo: RecentVideo | null;
    heroVideoTargetUrl: string;
    sessionCardsCount: number;
    totalWords: number;
    learningWords: number;
    isNewUser: boolean;
    isAllCaughtUp: boolean;
    weekActivity: boolean[];
    upcomingDue: number[];
}

export const dashboardContainerVariants: Variants = {
    hidden: { opacity: 0 },
    visible: {
        opacity: 1,
        transition: {
            staggerChildren: 0.04,
            delayChildren: 0.02,
        },
    },
};

export const dashboardItemVariants: Variants = {
    hidden: { opacity: 0, y: 10 },
    visible: {
        opacity: 1,
        y: 0,
        transition: { type: 'spring', bounce: 0, duration: 0.2 },
    },
};

export const computeWeekActivity = (
    stats: DashboardStats | null,
    currentDayIndex: number
): boolean[] => {
    if (stats?.weekDays && stats.weekDays.length === 7) {
        return stats.weekDays;
    }
    const reviewedToday = stats?.reviewedToday ?? false;
    const activeStreakCount = stats ? Math.min(stats.streakDays, 7) : 0;

    return Array.from({ length: 7 }, (_, idx) =>
        reviewedToday
            ? idx <= currentDayIndex && currentDayIndex - idx < activeStreakCount
            : idx < currentDayIndex && currentDayIndex - 1 - idx < activeStreakCount
    );
};

export const getHeroVideoTargetUrl = (latestRecentVideo: RecentVideo | null): string => {
    if (latestRecentVideo?.videoUrl && /^https?:\/\//i.test(latestRecentVideo.videoUrl)) {
        const timeParam = latestRecentVideo.currentTime && latestRecentVideo.currentTime > 5
            ? `&t=${Math.floor(latestRecentVideo.currentTime)}`
            : '';
        return `/videos?videoUrl=${encodeURIComponent(latestRecentVideo.videoUrl)}${timeParam}`;
    }
    return '/videos';
};

export const deriveDashboardMetrics = (
    stats: DashboardStats | null,
    statsLoading: boolean,
    recentVideos: RecentVideo[],
    now: Date = new Date()
): DerivedDashboardMetrics => {
    const currentDayIndex = (now.getDay() + 6) % 7; // Monday = 0, Sunday = 6
    const reviewedToday = stats?.reviewedToday ?? false;
    const activeStreakCount = stats ? Math.min(stats.streakDays, 7) : 0;
    const latestRecentVideo = recentVideos && recentVideos.length > 0 ? recentVideos[0] : null;
    const heroVideoTargetUrl = getHeroVideoTargetUrl(latestRecentVideo);

    const sessionCardsCount = stats ? (stats.sessionCards ?? stats.dueToday ?? 0) : 0;
    const totalWords = stats?.totalWords ?? 0;
    const learningWords = stats?.learningWords ?? 0;
    const isNewUser = !statsLoading && stats !== null && totalWords === 0;
    const isAllCaughtUp = !isNewUser && !statsLoading && stats !== null && sessionCardsCount === 0;
    const weekActivity = computeWeekActivity(stats, currentDayIndex);
    const upcomingDue = stats?.upcomingDue?.length === 7 ? stats.upcomingDue : [];

    return {
        currentDayIndex,
        reviewedToday,
        activeStreakCount,
        latestRecentVideo,
        heroVideoTargetUrl,
        sessionCardsCount,
        totalWords,
        learningWords,
        isNewUser,
        isAllCaughtUp,
        weekActivity,
        upcomingDue,
    };
};


export function planAssignments(items: AssignmentItem[], now: number) {
    const pending = items.filter(item => item.myAttempt?.status !== 'completed' && item.shareToken && item.id);
    const dated = pending.map(item => ({ item, due: Date.parse(item.dueAt || '') }))
        .filter(task => Number.isFinite(task.due)).sort((a, b) => a.due - b.due);
    const late = dated.filter(task => task.due < now);
    const next = dated.find(task => task.due >= now);
    const visible = [];
    if (late.length) visible.push({ item: late[late.length - 1].item, label: 'overdue' as const });
    if (next) visible.push({ item: next.item, label: 'due' as const });
    if (!dated.length && pending.length) visible.push({ item: pending[0], label: 'homework' as const });
    return { visible, more: pending.length > visible.length };
}

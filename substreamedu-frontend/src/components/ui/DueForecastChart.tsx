import React, { useMemo } from 'react';
import styles from './DueForecastChart.module.css';

export interface DueForecastChartProps {
    /** 7-day forecast array: index 0 = today, indices 1..6 = +1..+6 days */
    counts: number[];
    /** Optional reference date for computing weekday labels (defaults to today) */
    startDate?: Date;
    /** Optional accessible label */
    ariaLabel?: string;
    /** Optional caption shown on the top-left */
    caption?: string;
    locale?: string;
    hideTodayValue?: boolean;
    formatTotal?: (total: number) => string;
    className?: string;
}

const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

export const DueForecastChart: React.FC<DueForecastChartProps> = ({
    counts,
    startDate,
    ariaLabel = '7-day FSRS review forecast',
    caption = '7-day load',
    locale,
    hideTodayValue = false,
    formatTotal,
    className = '',
}) => {
    const normalized = useMemo(() => {
        const result: number[] = [];
        for (let i = 0; i < 7; i++) {
            const raw = counts[i];
            result.push(typeof raw === 'number' && Number.isFinite(raw) && raw > 0 ? Math.round(raw) : 0);
        }
        return result;
    }, [counts]);

    const maxCount = useMemo(() => Math.max(1, ...normalized), [normalized]);
    const totalWeek = useMemo(() => normalized.reduce((sum, n) => sum + n, 0), [normalized]);

    const dayLabels = useMemo(() => {
        const base = startDate ? new Date(startDate.getTime()) : new Date();
        return normalized.map((_, idx) => {
            if (!locale && idx === 0) return 'Now';
            const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() + idx);
            return locale ? d.toLocaleDateString(locale, { weekday: 'short' }) : WEEKDAY_SHORT[d.getDay()];
        });
    }, [normalized, startDate, locale]);

    const barMaxHeight = 28;
    const minNonZeroHeight = 4;

    return (
        <div
            className={`${styles.root} ${className}`.trim()}
            role="img"
            aria-label={`${ariaLabel}: ${normalized.map((n, i) => `${dayLabels[i]} ${n}`).join(', ')}`}
        >
            <div className={styles.header}>
                <span className={styles.caption}>{caption}</span>
                <span className={styles.total}>{formatTotal ? formatTotal(totalWeek) : `${totalWeek} total`}</span>
            </div>

            <div className={styles.bars}>
                {normalized.map((count, idx) => {
                    const isToday = idx === 0;
                    const barHeight =
                        count === 0
                            ? 2
                            : Math.max(minNonZeroHeight, Math.round((count / maxCount) * barMaxHeight));

                    return (
                        <div
                            key={idx}
                            className={styles.col}
                            data-today={isToday}
                            data-empty={count === 0}
                            data-tip={`${dayLabels[idx]}: ${count}`}
                        >
                            <span className={styles.value} aria-hidden="true">
                                {count > 0 && !(isToday && hideTodayValue) ? count : ''}
                            </span>
                            <div className={styles.track} aria-hidden="true">
                                <svg
                                    className={styles.barSvg}
                                    viewBox={`0 0 16 ${barMaxHeight}`}
                                    preserveAspectRatio="none"
                                >
                                    <rect
                                        x="0"
                                        y={barMaxHeight - barHeight}
                                        width="16"
                                        height={barHeight}
                                        rx="2"
                                        className={
                                            count === 0
                                                ? styles.barEmpty
                                                : isToday
                                                ? styles.barToday
                                                : styles.barUpcoming
                                        }
                                    />
                                </svg>
                            </div>
                            <span
                                className={`${styles.dayLabel} ${isToday ? styles.dayLabelToday : ''}`}
                                aria-hidden="true"
                            >
                                {dayLabels[idx]}
                            </span>
                        </div>
                    );
                })}
            </div>
        </div>
    );
};

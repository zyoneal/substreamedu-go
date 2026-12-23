import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FormattedMessage, useIntl } from 'react-intl';
import { ArrowRight, BookOpen, CalendarClock, Check, Play, RotateCcw } from 'lucide-react';
import { AssignmentItem, GroupService } from '../../../services/GroupService';
import { formatTimestampSec } from '../../../utils/videoTimestampUtils';
import { Button, Card, Skeleton } from '../../ui';
import { DerivedDashboardMetrics, planAssignments } from '../dashboardUtils';
import { QuickRecall } from './QuickRecall';
import styles from '../css/DashboardPage.module.css';

function Homework() {
    const intl = useIntl();
    const [assignments, setAssignments] = useState<AssignmentItem[] | null>([]);
    const [now, setNow] = useState(Date.now);
    useEffect(() => {
        let active = true;
        GroupService.listMyAssignments().then(items => {
            if (active) setAssignments(items);
        }).catch(() => { if (active) setAssignments(null); });
        return () => { active = false; };
    }, []);
    useEffect(() => {
        if (!assignments?.length) return;
        const timer = window.setInterval(() => setNow(Date.now()), 30000);
        return () => window.clearInterval(timer);
    }, [assignments]);
    if (!assignments) return <Link className={styles.planRow} to="/groups">
        <CalendarClock size={18} aria-hidden="true" />
        <FormattedMessage id="plan.offline" defaultMessage="Assignments unavailable · Open classes" />
    </Link>;
    const { visible, more } = planAssignments(assignments, now);
    return <>
        {visible.map(({ item, label }) => (
            <Link key={item.id} className={styles.planRow}
                to={`/lesson/${encodeURIComponent(item.shareToken)}?assignmentId=${encodeURIComponent(item.id)}`}>
                <CalendarClock size={18} aria-hidden="true" />
                <div className={styles.planText}>
                    <span className={label === 'overdue' ? styles.overdue : undefined}>
                        {label === 'overdue' ? <FormattedMessage id="plan.overdue" defaultMessage="Overdue" />
                            : label === 'due' ? <FormattedMessage id="plan.due" defaultMessage="Due" />
                            : <FormattedMessage id="plan.homework" defaultMessage="Assignment" />}
                        {label !== 'homework' && item.dueAt && <time dateTime={item.dueAt}>
                            {' '}{intl.formatDate(item.dueAt, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                        </time>}
                    </span>
                    <strong>{item.title}{item.groupName && ' · ' + item.groupName}</strong>
                </div>
                <ArrowRight size={16} aria-hidden="true" />
            </Link>
        ))}
        {more && <Link to="/groups" className={styles.planRow}>
            <FormattedMessage id="plan.more" defaultMessage="More assignments in classes" />
            <ArrowRight size={16} aria-hidden="true" />
        </Link>}
    </>;
}

interface Props {
    metrics: DerivedDashboardMetrics;
    loading: boolean;
    unavailable: boolean;
    retry: () => void;
}

export function DailyPlan({ metrics, loading, unavailable, retry }: Props) {
    const { isNewUser, isAllCaughtUp, heroVideoTargetUrl, sessionCardsCount } = metrics;
    const hasVideo = heroVideoTargetUrl !== '/videos';
    return (
        <Card className={styles.plan}>
            <Homework />
            {loading ? <Skeleton variant="line" /> : unavailable ? (
                <div className={styles.planRow}>
                    <span role="status"><FormattedMessage id="plan.unavailable" defaultMessage="Review queue unavailable" /></span>
                    <Button variant="secondary" onClick={retry}><FormattedMessage id="plan.retry" defaultMessage="Retry" /></Button>
                </div>
            ) : isNewUser ? (
                <div className={styles.planRow}>
                    <BookOpen size={18} aria-hidden="true" />
                    <FormattedMessage id="plan.first" defaultMessage="Save your first phrase to start a review queue." />
                </div>
            ) : isAllCaughtUp ? (
                <div className={styles.planRow}><Check size={18} aria-hidden="true" />
                    <FormattedMessage id="plan.empty" defaultMessage="No cards due" /></div>
            ) : (
                <Link className={styles.planRow} to="/learning">
                    <RotateCcw size={18} aria-hidden="true" />
                    <strong><FormattedMessage id="plan.review" defaultMessage="Review {count, plural, one {# card} other {# cards}}"
                        values={{ count: sessionCardsCount }} /></strong>
                    <ArrowRight size={16} aria-hidden="true" />
                </Link>
            )}
            <Link className={styles.planRow} to={heroVideoTargetUrl}>
                <Play size={18} aria-hidden="true" />
                {hasVideo ? <div className={styles.planText}>
                    <span><FormattedMessage id="plan.resume" defaultMessage="Continue video" />
                        {metrics.latestRecentVideo?.currentTime && metrics.latestRecentVideo.currentTime > 5
                            ? ' · ' + formatTimestampSec(metrics.latestRecentVideo.currentTime) : null}</span>
                    <strong>{metrics.latestRecentVideo?.name}</strong>
                </div> : <FormattedMessage id="plan.video" defaultMessage="Choose a video" />}
                <ArrowRight size={16} aria-hidden="true" />
            </Link>
            {!loading && <QuickRecall beginner={isNewUser} />}
        </Card>
    );
}

import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FormattedMessage, useIntl } from 'react-intl';
import { ArrowRight, ClipboardList } from 'lucide-react';
import { AssignmentItem, GroupService } from '../../../services/GroupService';
import { planAssignments } from '../dashboardUtils';
import styles from '../css/DashboardPage.module.css';

export function Homework() {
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
        <span><FormattedMessage id="plan.offline" defaultMessage="Assignments unavailable · Open classes" /></span>
        <ArrowRight size={20} aria-hidden="true" />
    </Link>;
    const { visible, more } = planAssignments(assignments, now);
    return <>
        {visible.map(({ item, label }) => (
            <Link key={item.id} className={styles.planRow}
                to={`/lesson/${encodeURIComponent(item.shareToken)}?assignmentId=${encodeURIComponent(item.id)}`}>
                <ClipboardList size={22} aria-hidden="true" />
                <span>
                    <small data-overdue={label === 'overdue'}>
                        {label === 'overdue' ? <FormattedMessage id="plan.overdue" defaultMessage="Overdue" />
                            : label === 'due' ? <FormattedMessage id="plan.due" defaultMessage="Due" />
                            : <FormattedMessage id="plan.homework" defaultMessage="Assignment" />}
                        {label !== 'homework' && item.dueAt && <time dateTime={item.dueAt}>
                            {' '}{intl.formatDate(item.dueAt, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                        </time>}
                    </small>{' '}
                    <strong>{item.title}{item.groupName && ' · ' + item.groupName}</strong>
                </span>
                <ArrowRight size={20} aria-hidden="true" />
            </Link>
        ))}
        {more && <Link to="/groups" className={styles.planRow}>
            <span><FormattedMessage id="plan.more" defaultMessage="More assignments in classes" /></span>
            <ArrowRight size={20} aria-hidden="true" />
        </Link>}
    </>;
}

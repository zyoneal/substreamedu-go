import React, { useEffect, useState } from 'react';
import { useIntl } from 'react-intl';
import { useAssignmentAvailability } from './useAssignmentAvailability';
import { useTeacherDrafts, useUnsavedWarning } from './useTeacherDrafts';
import { SubmissionReview } from './SubmissionReview';
import { Link } from 'react-router-dom';
import { AssignmentItem, GroupService, LearningGroup } from '../../services/GroupService';
import { LessonResponse } from '../../services/LessonService';
import { useTeacherCopy } from '../../locales/teacher';
import { Button, Input, Modal, Skeleton, Textarea } from '../ui';
import styles from './LessonLibraryPage.module.css';

export type TeacherPanel = { lesson: LessonResponse; mode: 'assign' | 'results' };

function Results({ lesson, groupId, drafts }: { lesson: LessonResponse; groupId: string; drafts: ReturnType<typeof useTeacherDrafts> }) {
    const lessonId = lesson.id;
    const t = useTeacherCopy();
    const [items, setItems] = useState<AssignmentItem[]>();
    const [retry, setRetry] = useState(0);
    const [error, setError] = useState(false);
    useEffect(() => {
        let active = true;
        setError(false);
        GroupService.listGroupAssignments(groupId).then(list => {
            if (active) setItems(list.filter(item => item.lessonId === lessonId));
        }).catch(() => { if (active) setError(true); });
        return () => { active = false; };
    }, [lessonId, groupId, retry]);
    if (error) return <Button onClick={() => setRetry(n => n + 1)}>{t.retry}</Button>;
    if (!items) return <Skeleton variant="card" />;
    if (!items.length) return <p>{t.noResults}</p>;
    return <>{items.map(item => (
        <section key={item.id}>
            <strong>{item.title} · {t.completed} {item.completedCount || 0}/{item.totalStudents || 0}</strong>
            {item.attempts?.some(a=>a.status === 'completed') && <>
                <h3>{t.submittedWork}</h3>
                {item.attempts.filter(a=>a.status === 'completed').map(attempt =>
                    <SubmissionReview {...drafts.review(groupId, item.id, attempt.userId)} key={attempt.userId} assignmentId={item.id} attempt={attempt} lesson={lesson} />
                )}
                {!!item.questionResults?.length && <h3>{t.classSummary}</h3>}
            </>}
            {item.questionResults?.map((result, index) => (
                <div key={index} className={styles.question}>
                    <strong>{result.prompt}</strong>
                    <div className={styles.headerActions}>
                        <span>{t.answered} · {result.answered}</span>
                        <span>{t.correct} · {result.correct}</span>
                        <span>{t.incorrect} · {result.answered - result.correct}</span>
                        <span>{t.skipped} · {Math.max(0, (item.completedCount || 0) - result.answered)}</span>
                    </div>
                </div>
            ))}
        </section>
    ))}</>;
}

export function TeacherAssignments({ lesson, mode, onClose, onAssigned }: TeacherPanel & {
    onClose: () => void; onAssigned: () => void;
}) {
    const t = useTeacherCopy();
    const [groups, setGroups] = useState<LearningGroup[]>();
    const [retry, setRetry] = useState(0);
    const [error, setError] = useState(false);
    const [selected, setSelected] = useState<string[]>([]);
    const intl = useIntl();
    const { status, available, check, lookup, mark } = useAssignmentAvailability(lesson.id, mode === 'assign' ? groups : undefined);
    const drafts = useTeacherDrafts();
    const [confirming, setConfirming] = useState(false);
    const [sending, setSending] = useState(false);
    const busy = sending || drafts.busy;
    const [instructions, setInstructions] = useState('');
    const [due, setDue] = useState('');
    const [sent, setSent] = useState({ instructions: '', due: '' });
    const pending = selected.filter(available);
    const canEdit = groups?.some(group => available(group.id));
    const dirty = drafts.dirty || (mode === 'assign' && (pending.length > 0 || instructions !== sent.instructions || due !== sent.due));
    useUnsavedWarning(dirty);
    useEffect(() => {
        let active = true;
        setError(false);
        GroupService.listGroups().then(list => {
            if (active) setGroups(list.filter(group => group.myRole === 'teacher'));
        }).catch(() => { if (active) setError(true); });
        return () => { active = false; };
    }, [retry]);

    const assign = async (event: React.FormEvent) => {
        event.preventDefault();
        if (busy || !pending.length) return;
        setSending(true);
        await Promise.all(pending.map(async id => {
            try {
                const existing = await lookup(id);
                if (existing) {
                    mark(id, { dueAt: existing.dueAt });
                    return;
                }
                await GroupService.createAssignment(id, {
                    lessonId: lesson.id, instructions: instructions.trim(),
                    dueAt: due ? new Date(due).toISOString() : undefined,
                });
                mark(id, 'assigned');
                setSent({ instructions, due });
                onAssigned();
            } catch {
                mark(id, 'retry');
            }
        }));
        setSending(false);
    };

    const close = () => {
        if (busy) return;
        if (confirming) setConfirming(false);
        else if (dirty) setConfirming(true);
        else onClose();
    };
    const title = t[mode] + ' · ' + lesson.title;
    const groupId = selected[0] || groups?.[0]?.id;
    return <Modal isOpen onClose={close} ariaLabel={confirming ? t.unsaved : title} size="lg">
        {confirming && <>
            <Modal.Header title={t.unsaved} onClose={close} />
            <Modal.Body>{mode === 'assign' ? t.unsentTask : t.unsentFeedback}</Modal.Body>
            <Modal.Footer>
                <Button autoFocus onClick={close}>{t.keepEditing}</Button>
                <Button variant="secondary" onClick={onClose}>{t.discard}</Button>
            </Modal.Footer>
        </>}
        <div className={confirming ? 'hidden' : 'contents'} hidden={confirming}>
        <Modal.Header title={title} onClose={close} />
        <Modal.Body>
            {error ? <Button onClick={() => setRetry(n => n + 1)}>{t.retry}</Button>
                : !groups ? <Skeleton variant="card" />
                : !groups.length ? <Link to="/groups">{t.empty}</Link>
                : mode === 'results' ? <div className={styles.modalForm}>
                    <select className={styles.select} aria-label={t.groups} disabled={busy} value={groupId}
                        onChange={event => setSelected([event.target.value])}>
                        {groups.map(group => <option key={group.id} value={group.id}>{group.name}{drafts.hasDraft(group.id) && ' · ' + t.draft}</option>)}
                    </select>
                    {groupId && <Results drafts={drafts} key={groupId} groupId={groupId} lesson={lesson} />}
                </div> : <form id="assign-lesson" className={styles.modalForm} onSubmit={assign}>
                    {groups.map(({ id, name }) => {
                        const state = status[id] || 'checking';
                        return <div key={id} className={styles.headerActions}>
                            <label><input type="checkbox" checked={selected.includes(id) || typeof state === 'object'}
                                disabled={busy || !available(id)}
                                onChange={event => setSelected(event.target.checked
                                    ? [...selected, id] : selected.filter(value => value !== id))} /> {name}</label>
                            <span className={styles.metaRow} role="status">
                                {typeof state === 'object'
                                    ? t.existing + ' · ' + (state.dueAt ? intl.formatDate(state.dueAt, {
                                        year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
                                    }) : t.noDeadline)
                                    : state !== 'available' && t[state]}
                            </span>
                            {state === 'checkFailed' && <Button type="button" variant="secondary" size="sm"
                                onClick={() => check(id)}>{t.retry}</Button>}
                        </div>;
                    })}
                    <label>{t.instructions}<Textarea disabled={busy || !canEdit} value={instructions}
                        onChange={event => setInstructions(event.target.value)} /></label>
                    <label>{t.due}<Input type="datetime-local" disabled={busy || !canEdit} value={due}
                        onChange={event => setDue(event.target.value)} /></label>
                </form>}
        </Modal.Body>
        <Modal.Footer>
            <Button variant="secondary" disabled={busy} onClick={close}>{t.done}</Button>
            {mode === 'assign' && !!groups?.length && <Button type="submit" form="assign-lesson"
                disabled={busy || !pending.length}>{t.send}</Button>}
        </Modal.Footer>
        </div>
    </Modal>;
}

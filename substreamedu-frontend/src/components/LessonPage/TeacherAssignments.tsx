import React, { CSSProperties, useEffect, useLayoutEffect, useState } from 'react';
import { useIntl } from 'react-intl';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { AssignmentItem, GroupService, LearningGroup } from '../../services/GroupService';
import { LessonResponse } from '../../services/LessonService';
import { useTeacherCopy } from '../../locales/teacher';
import { ClassBench } from '../GroupsPage/ClassBench';
import { benchOf, columnsFor, crowdOf } from '../GroupsPage/classes.logic';
import { homeworkCrowd } from '../GroupsPage/classroom/classroom.logic';
import base from '../GroupsPage/GroupsPage.module.css';
import { Book } from './room/Book';
import { lessonSize, thickness } from './room/lessonRoom.logic';
import styles from './room/LessonRoom.module.css';
import { SubmissionReview } from './SubmissionReview';
import { useAssignmentAvailability } from './useAssignmentAvailability';
import { useTeacherDrafts } from './useTeacherDrafts';

export type TeacherPanel = { lesson: LessonResponse; mode: 'assign' | 'results' };

interface Props extends TeacherPanel {
  onClose: () => void;
  onAssigned: () => void;
  /** What would be lost if the teacher left now. */
  onWork: (work: { dirty: boolean; busy: boolean }) => void;
}

const columns = (count: number) => ({ '--columns': count } as CSSProperties);

/** The lesson comes to the classes: a pressed bench gets it, and later those who have done it stand on the bench (Spec 209). */
export function TeacherAssignments({ lesson, mode, onClose, onAssigned, onWork }: Props) {
  const t = useTeacherCopy();
  const intl = useIntl();
  const [groups, setGroups] = useState<LearningGroup[]>();
  const [retry, setRetry] = useState(0);
  const [failed, setFailed] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const { status, available, check, lookup, mark } = useAssignmentAvailability(lesson.id, mode === 'assign' ? groups : undefined);
  const drafts = useTeacherDrafts();
  const [sending, setSending] = useState(false);
  const [instructions, setInstructions] = useState('');
  const [due, setDue] = useState('');
  const [sent, setSent] = useState({ instructions: '', due: '' });

  const busy = sending || drafts.busy;
  const pending = selected.filter(available);
  const canEdit = groups?.some(group => available(group.id));
  const dirty = drafts.dirty || (mode === 'assign' && (pending.length > 0 || instructions !== sent.instructions || due !== sent.due));
  // Before the next press: the button is free as soon as it is drawn, and the page has to know that too.
  useLayoutEffect(() => { onWork({ dirty, busy }); }, [dirty, busy, onWork]);

  useEffect(() => {
    let active = true;
    setFailed(false);
    GroupService.listGroups()
      .then(list => { if (active) setGroups(list.filter(group => group.myRole === 'teacher')); })
      .catch(() => { if (active) setFailed(true); });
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
          lessonId: lesson.id, instructions: instructions.trim(), dueAt: due ? new Date(due).toISOString() : undefined,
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

  const stateOf = (id: string) => {
    const state = status[id] || 'checking';
    if (state === 'available') {
      return selected.includes(id)
        ? intl.formatMessage({ id: 'lesson.picked', defaultMessage: 'Chosen' })
        : intl.formatMessage({ id: 'lesson.pick', defaultMessage: 'Choose' });
    }
    if (typeof state !== 'object') return t[state];
    const day = state.dueAt
      ? intl.formatDate(state.dueAt, { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
      : t.noDeadline;
    return `${t.existing} · ${day}`;
  };

  const groupId = selected[0] || groups?.[0]?.id;
  const ready = !failed && Boolean(groups?.length);
  const crowds = (groups ?? []).map(group => crowdOf(group.memberCount, 'teacher', groups?.length ?? 1));
  const done = <button type="button" className={base.textButton} disabled={busy} onClick={onClose}>{t.done}</button>;
  return (
    <section className={`${base.page} ${styles.page} ${styles.inClass}`} aria-labelledby="lessons-title">
      <div className={`${base.panel} ${styles.tall}`}>
        <button type="button" className={`${base.textButton} ${styles.backLink}`} disabled={busy} onClick={onClose}>
          <ArrowLeft size={18} aria-hidden="true" />{intl.formatMessage({ id: 'lesson.toLessons', defaultMessage: 'All lessons' })}
        </button>
        <h1 id="lessons-title" className={styles.smallTitle}>{t[mode]}</h1>
        <div className={`${styles.pile} ${styles.beside}`} aria-hidden="true">
          <Book title={lesson.title} note={lesson.target_level || 'B1'} thick={thickness(lessonSize(lesson.content))} />
        </div>
        {!ready ? null : mode === 'assign' ? (
          <form className={`${base.create} ${styles.form}`} onSubmit={assign}>
            <p className={styles.after}>{intl.formatMessage({ id: 'lesson.chooseClass', defaultMessage: 'Press a class to give it this lesson.' })}</p>
            <label htmlFor="assign-instructions">{t.instructions}</label>
            <div className={base.field}>
              <textarea id="assign-instructions" rows={3} disabled={busy || !canEdit} value={instructions} onChange={event => setInstructions(event.target.value)} />
            </div>
            <label htmlFor="assign-due">{t.due}</label>
            <div className={base.field}>
              <input id="assign-due" type="datetime-local" disabled={busy || !canEdit} value={due} onChange={event => setDue(event.target.value)} />
            </div>
            <div className={base.actions}>
              <button type="submit" className={base.boxButton} disabled={busy || !pending.length}>{t.send}</button>
              {done}
            </div>
          </form>
        ) : (
          <div className={`${base.create} ${styles.form}`}>
            <p className={styles.after}>{intl.formatMessage({ id: 'lesson.handed', defaultMessage: 'Those who have submitted the work stand on the bench. Press a name to check the answers.' })}</p>
            <label htmlFor="results-class">{t.groups}</label>
            <div className={base.field}>
              <select id="results-class" className={styles.select} disabled={busy} value={groupId} onChange={event => setSelected([event.target.value])}>
                {groups?.map(group => <option key={group.id} value={group.id}>{group.name}{drafts.hasDraft(group.id) && ` · ${t.draft}`}</option>)}
              </select>
            </div>
            <div className={base.actions}>{done}</div>
          </div>
        )}
      </div>

      <div className={styles.view} data-few={mode === 'assign' && crowds.length < 4}>
        {failed ? (
          <div className={base.message} role="alert">
            <h2>{t.failure}</h2>
            <button type="button" className={base.boxButton} onClick={() => setRetry(count => count + 1)}>{t.retry}</button>
          </div>
        ) : !groups ? (
          <p className={base.wait} role="status">{intl.formatMessage({ id: 'groups.loading', defaultMessage: 'Loading groups' })}</p>
        ) : !groups.length ? (
          <div className={base.message}>
            <h2>{t.empty}</h2>
            <Link to="/groups" className={base.boxButton}>{t.groups}<ArrowRight size={24} aria-hidden="true" /></Link>
          </div>
        ) : mode === 'results' ? (
          groupId && <Results key={groupId} groupId={groupId} lesson={lesson} drafts={drafts} />
        ) : (
          <ul className={`${base.benches} ${styles.benches}`} style={columns(columnsFor(crowds))}>
            {groups.map((group, index) => {
              const { id, name } = group;
              const has = status[id] === 'assigned' || typeof status[id] === 'object';
              return (
                <ClassBench key={id} bench={benchOf(group)} crowd={crowds[index]} index={Math.min(index, 4)} facts={[group.targetLevel || 'B1']}
                  chosen={has || selected.includes(id) || undefined}>
                  <input type="checkbox" className={styles.choose} aria-label={name} checked={selected.includes(id) || has} disabled={busy || !available(id)}
                    onChange={event => setSelected(event.target.checked ? [...selected, id] : selected.filter(value => value !== id))} />
                  <p className={styles.state}>
                    <span className={styles.tick} aria-hidden="true" />
                    <span role="status">{stateOf(id)}</span>
                    {status[id] === 'checkFailed' && <button type="button" className={base.textButton} onClick={() => check(id)}>{t.retry}</button>}
                  </p>
                </ClassBench>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}

function Results({ lesson, groupId, drafts }: { lesson: LessonResponse; groupId: string; drafts: ReturnType<typeof useTeacherDrafts> }) {
  const t = useTeacherCopy();
  const intl = useIntl();
  const [items, setItems] = useState<AssignmentItem[]>();
  const [retry, setRetry] = useState(0);
  const [failed, setFailed] = useState(false);
  const { id: lessonId } = lesson;
  useEffect(() => {
    let active = true;
    setFailed(false);
    GroupService.listGroupAssignments(groupId)
      .then(list => { if (active) setItems(list.filter(item => item.lessonId === lessonId)); })
      .catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [lessonId, groupId, retry]);

  if (failed) {
    return (
      <div className={base.message} role="alert">
        <h2>{t.failure}</h2>
        <button type="button" className={base.boxButton} onClick={() => setRetry(count => count + 1)}>{t.retry}</button>
      </div>
    );
  }
  if (!items) return <p className={base.wait} role="status">{intl.formatMessage({ id: 'lesson.loadingWork', defaultMessage: 'Loading the work' })}</p>;
  if (!items.length) return <div className={base.message}><h2>{t.noResults}</h2></div>;
  const crowds = items.map(item => homeworkCrowd(item, true));
  return (
    <ul className={`${base.benches} ${styles.benches}`} style={columns(columnsFor(crowds.filter(({ people }) => people.length)))}>
      {items.map((item, index) => {
        const submitted = item.attempts?.filter(attempt => attempt.status === 'completed') ?? [];
        return (
          <ClassBench key={item.id} bench={{ id: item.id, name: item.title, members: 0 }} crowd={crowds[index]} index={index}
            facts={[`${t.completed} ${item.completedCount || 0} / ${item.totalStudents || 0}`]}>
            <div className={styles.work}>
              {submitted.length > 0 ? <>
                <h2>{t.submittedWork}</h2>
                {submitted.map(attempt => (
                  <SubmissionReview key={attempt.userId} assignmentId={item.id} attempt={attempt} lesson={lesson} {...drafts.review(groupId, item.id, attempt.userId)} />
                ))}
              </> : !item.questionResults?.length && <p>{intl.formatMessage({ id: 'lesson.noWork', defaultMessage: 'Nobody has submitted the work yet.' })}</p>}
              {Boolean(item.questionResults?.length) && <>
                <h2>{t.classSummary}</h2>
                <ol className={styles.summary}>
                  {item.questionResults?.map((result, place) => {
                    const wrong = result.answered - result.correct;
                    const skipped = Math.max(0, (item.completedCount || 0) - result.answered);
                    return (
                      <li key={place}>
                        <strong>{result.prompt}</strong>
                        <span className={styles.bar} aria-hidden="true">
                          <span style={{ flexGrow: result.correct }} data-kind="correct" />
                          <span style={{ flexGrow: wrong }} data-kind="wrong" />
                          <span style={{ flexGrow: skipped }} data-kind="skipped" />
                        </span>
                        <span className={styles.numbers}>
                          <span>{t.answered} · {result.answered}</span>
                          <span data-kind="correct">{t.correct} · {result.correct}</span>
                          <span data-kind="wrong">{t.incorrect} · {wrong}</span>
                          <span data-kind="skipped">{t.skipped} · {skipped}</span>
                        </span>
                      </li>
                    );
                  })}
                </ol>
              </>}
            </div>
          </ClassBench>
        );
      })}
    </ul>
  );
}

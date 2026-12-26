import React, { CSSProperties, FormEvent, useRef, useState } from 'react';
import { useIntl } from 'react-intl';
import { Link } from 'react-router-dom';
import { ArrowRight, Plus, Trash2 } from 'lucide-react';
import { AssignmentAttemptSummary, AssignmentItem, CreateAssignmentPayload } from '../../../services/GroupService';
import { ClassBench } from '../ClassBench';
import { columnsFor } from '../classes.logic';
import base from '../GroupsPage.module.css';
import { endOfDay, homeworkCrowd, isOverdue } from './classroom.logic';
import { useMyLessons } from './useMyLessons';
import { shortDay } from './useProgress';
import styles from './Classroom.module.css';

interface Props {
  assignments: readonly AssignmentItem[];
  isTeacher: boolean;
  onDelete: (assignment: AssignmentItem) => void;
  onAssign: (payload: CreateAssignmentPayload) => Promise<void>;
}

const EMPTY = { lessonId: '', title: '', due: '', instructions: '' };

/** Every piece of homework is a bench: who did it stands on it, who only began looks out of it. */
export function Homework({ assignments, isTeacher, onDelete, onAssign }: Props) {
  const intl = useIntl();
  const [draft, setDraft] = useState<typeof EMPTY | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  /** The form gives the focus back to the button that opened it. */
  const closed = useRef(false);
  const close = () => { closed.current = true; setDraft(null); };
  const { lessons, loading } = useMyLessons(Boolean(draft));
  const lesson = lessons.find(({ id }) => id === draft?.lessonId) ?? lessons[0];

  const statusOf = (attempt: AssignmentAttemptSummary | undefined, dueAt?: string) => {
    if (attempt?.status === 'completed') {
      return attempt.maxScore
        ? intl.formatMessage({ id: 'group.attemptScore', defaultMessage: 'Completed · {score}/{max}' }, { score: attempt.score ?? 0, max: attempt.maxScore })
        : intl.formatMessage({ id: 'group.attemptDone', defaultMessage: 'Completed' });
    }
    if (isOverdue({ dueAt, myAttempt: attempt })) return intl.formatMessage({ id: 'group.attemptOverdue', defaultMessage: 'Overdue' });
    return attempt?.status === 'opened'
      ? intl.formatMessage({ id: 'group.attemptOpened', defaultMessage: 'In progress' })
      : intl.formatMessage({ id: 'group.attemptNew', defaultMessage: 'Not started' });
  };
  const dueOf = (iso?: string) => (iso ? [intl.formatMessage({ id: 'group.due', defaultMessage: 'Due {date}' }, { date: shortDay(intl, iso) })] : []);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!draft || !lesson || busy) return;
    setBusy(true);
    setFailed(false);
    try {
      await onAssign({ lessonId: lesson.id, title: draft.title.trim() || undefined, instructions: draft.instructions.trim() || undefined, dueAt: endOfDay(draft.due) });
      close();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  const crowds = assignments.map(assignment => homeworkCrowd(assignment, isTeacher));
  return (
    <section className={styles.section} aria-labelledby="class-homework">
      <div className={styles.aside}>
        <h2 id="class-homework">{intl.formatMessage({ id: 'group.assignments', defaultMessage: 'Assignments' })}</h2>
        {!draft ? <>
          <p>{isTeacher
            ? intl.formatMessage({ id: 'class.homeworkTeacher', defaultMessage: 'Who has finished stands on the assignment. Who has only started is looking out of it.' })
            : intl.formatMessage({ id: 'class.homeworkStudent', defaultMessage: 'Finish an assignment and your figure will stand on it.' })}</p>
          {isTeacher && (
            <button type="button" className={`${base.boxButton} ${styles.add}`} autoFocus={closed.current} onClick={() => { setDraft(EMPTY); setFailed(false); }}>
              <Plus size={24} aria-hidden="true" />
              {intl.formatMessage({ id: 'group.assign', defaultMessage: 'Assign homework' })}
            </button>
          )}
        </> : loading ? (
          <p role="status">{intl.formatMessage({ id: 'common.loading', defaultMessage: 'Loading…' })}</p>
        ) : !lesson ? (
          <div className={styles.form}>
            <p>{intl.formatMessage({ id: 'group.noLessonsHint', defaultMessage: 'Generate and save a lesson in Video Player Lesson Studio first, then assign it here.' })}</p>
            <div className={base.actions}>
              <Link to="/videos" className={base.boxButton}>{intl.formatMessage({ id: 'group.openPlayer', defaultMessage: 'Open Video Player' })}<ArrowRight size={24} aria-hidden="true" /></Link>
              <button type="button" className={base.textButton} onClick={close}>{intl.formatMessage({ id: 'common.cancel', defaultMessage: 'Cancel' })}</button>
            </div>
          </div>
        ) : (
          <form className={`${base.create} ${styles.form}`} onSubmit={submit}
            onKeyDown={event => { if (event.key === 'Escape' && !busy && !event.nativeEvent.isComposing) close(); }}>
            <label htmlFor="assign-lesson">{intl.formatMessage({ id: 'group.lesson', defaultMessage: 'Lesson' })}</label>
            <div className={base.field}>
              <select id="assign-lesson" autoFocus value={lesson.id} onChange={event => setDraft({ ...draft, lessonId: event.target.value })}>
                {lessons.map(({ id, title, target_level }) => <option key={id} value={id}>[{target_level || 'B1'}] {title}</option>)}
              </select>
            </div>
            <label htmlFor="assign-title">{intl.formatMessage({ id: 'group.customTitle', defaultMessage: 'Custom title (optional)' })}</label>
            <div className={base.field}>
              <input id="assign-title" value={draft.title} autoComplete="off" onChange={event => setDraft({ ...draft, title: event.target.value })} />
            </div>
            <label htmlFor="assign-due">{intl.formatMessage({ id: 'group.dueDate', defaultMessage: 'Due date (optional)' })}</label>
            <div className={base.field}>
              <input id="assign-due" type="date" value={draft.due} onChange={event => setDraft({ ...draft, due: event.target.value })} />
            </div>
            <label htmlFor="assign-instructions">{intl.formatMessage({ id: 'group.instructions', defaultMessage: 'Instructions for students (optional)' })}</label>
            <div className={base.field}>
              <textarea id="assign-instructions" rows={3} value={draft.instructions} onChange={event => setDraft({ ...draft, instructions: event.target.value })} />
            </div>
            {failed && <p role="alert" className={base.alert}>{intl.formatMessage({ id: 'class.assignFailed', defaultMessage: 'Could not assign the lesson. Please try again.' })}</p>}
            <div className={base.actions}>
              <button type="submit" className={base.boxButton} disabled={busy}>
                {busy ? intl.formatMessage({ id: 'group.assigning', defaultMessage: 'Assigning...' }) : intl.formatMessage({ id: 'group.assign', defaultMessage: 'Assign homework' })}
              </button>
              <button type="button" className={base.textButton} onClick={close} disabled={busy}>{intl.formatMessage({ id: 'common.cancel', defaultMessage: 'Cancel' })}</button>
            </div>
          </form>
        )}
      </div>

      <div className={styles.tasks} style={{ '--columns': columnsFor(crowds.filter(({ people }) => people.length)) } as CSSProperties}>
        <ul className={base.benches}>
          {draft && lesson && (
            <ClassBench bench={{ id: 'new', name: draft.title.trim() || lesson.title, members: 0 }} crowd={{ people: [], more: 0 }} index={0}
              facts={[lesson.target_level || 'B1', ...dueOf(endOfDay(draft.due))]} />
          )}
          {assignments.map((assignment, index) => (
            <ClassBench
              key={assignment.id}
              bench={{ id: assignment.id, name: assignment.title, members: 0 }}
              crowd={crowds[index]}
              index={Math.min(index, 4)}
              facts={[assignment.targetLevel, ...(isTeacher ? [] : [statusOf(assignment.myAttempt, assignment.dueAt)]), ...dueOf(assignment.dueAt)]}
              to={isTeacher ? `/lesson/${assignment.shareToken}` : `/lesson/${assignment.shareToken}?assignmentId=${assignment.id}`}
            >
              <div className={styles.under}>
                {assignment.instructions && <p>{assignment.instructions}</p>}
                {isTeacher && <Handed assignment={assignment} statusOf={statusOf} onDelete={() => onDelete(assignment)} />}
              </div>
            </ClassBench>
          ))}
        </ul>
        {!assignments.length && !draft && (
          <p className={styles.none}>{isTeacher
            ? intl.formatMessage({ id: 'class.noHomeworkTeacher', defaultMessage: 'No assignments yet. Assign a saved lesson, and here you will see who has finished it.' })
            : intl.formatMessage({ id: 'class.noHomeworkStudent', defaultMessage: 'The teacher has not assigned anything yet.' })}</p>
        )}
      </div>
    </section>
  );
}

interface HandedProps {
  assignment: AssignmentItem;
  statusOf: (attempt: AssignmentAttemptSummary, dueAt?: string) => string;
  onDelete: () => void;
}

function Handed({ assignment: { id, title, attempts = [], completedCount = 0, totalStudents = 0, dueAt }, statusOf, onDelete }: HandedProps) {
  const intl = useIntl();
  const [open, setOpen] = useState(false);
  const count = intl.formatMessage({ id: 'group.completedOf', defaultMessage: '{done} / {total} completed' }, { done: completedCount, total: totalStudents });
  return <>
    <div className={styles.line}>
      {attempts.length > 0
        ? <button type="button" className={base.textButton} aria-expanded={open} aria-controls={`handed-${id}`} onClick={() => setOpen(!open)}>{count}</button>
        : <span>{count}</span>}
      <button type="button" className={styles.icon} onClick={onDelete}
        aria-label={intl.formatMessage({ id: 'group.deleteNamed', defaultMessage: 'Delete {title}' }, { title })}>
        <Trash2 size={20} aria-hidden="true" />
      </button>
    </div>
    {open && (
      <ul id={`handed-${id}`} className={styles.attempts}>
        {attempts.map(attempt => (
          <li key={attempt.userId}>
            <span>{attempt.email || intl.formatMessage({ id: 'groups.roleStudent', defaultMessage: 'Student' })}</span>
            <span>{statusOf(attempt, dueAt)}</span>
          </li>
        ))}
      </ul>
    )}
  </>;
}

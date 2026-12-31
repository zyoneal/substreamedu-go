import React, { useId, useState } from 'react';
import { useIntl } from 'react-intl';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { useTeacherCopy } from '../../locales/teacher';
import { AssignmentAttemptSummary, GroupService, StudentAttempt } from '../../services/GroupService';
import type { LessonResponse } from '../../services/LessonService';
import { nameOf } from '../GroupsPage/classroom/useProgress';
import base from '../GroupsPage/GroupsPage.module.css';
import styles from './SubmissionReview.module.css';

interface Props {
    assignmentId: string;
    attempt: AssignmentAttemptSummary;
    lesson: LessonResponse;
    draft?: string;
    updateDraft: (text?: string, saving?: boolean) => void;
}

export function SubmissionReview({ assignmentId, attempt, lesson, draft, updateDraft }: Props) {
    const t = useTeacherCopy();
    const intl = useIntl();
    const field = useId();
    const [expanded, setExpanded] = useState(false);
    const [work, setWork] = useState<StudentAttempt>();
    const feedback = draft ?? work?.feedback ?? '';
    const [status, setStatus] = useState<'idle'|'loading'|'saving'|'failed'|'saved'>('idle');
    const text = feedback.trim();
    const busy = status === 'saving';

    async function load() {
        setStatus('loading');
        try {
            const result = await GroupService.reviewSubmission(assignmentId, attempt.userId);
            if (result.status !== 'completed' || result.assignmentId !== assignmentId ||
                result.lessonId !== lesson.id || !result.answers) throw Error('Invalid submission');
            setWork(result);
            if (draft !== undefined && draft.trim() === (result.feedback || '')) updateDraft();
            setStatus('idle');
        } catch {
            setStatus('failed');
        }
    }

    async function save() {
        if (!work || busy) return;
        updateDraft(feedback, true);
        setStatus('saving');
        try {
            await GroupService.saveFeedback(assignmentId, attempt.userId, text);
            setWork({...work, feedback:text});
            updateDraft();
            setStatus('saved');
        } catch {
            updateDraft(feedback);
            setStatus('failed');
        }
    }

    function answer(key: string, prompt: string, value: string | undefined, expected: string, correct: boolean) {
        return <li key={key} className={styles.answer} data-correct={correct}>
            <strong>{prompt}</strong>
            <span>{t.studentAnswer} · <b>{value?.trim() || t.skipped}</b></span>
            {correct ? <span className={styles.mark}>{t.correct}</span> : <span>{t.correctAnswer} · <b>{expected}</b></span>}
        </li>;
    }

    return <div className={styles.row}>
        <button type="button" className={styles.toggle} aria-expanded={expanded} onClick={() => {
            setExpanded(!expanded);
            if (!expanded && !work && status !== 'loading') void load();
        }}>
            {expanded ? <ChevronDown size={20} aria-hidden="true" /> : <ChevronRight size={20} aria-hidden="true" />}
            <strong data-private>{nameOf(intl, attempt)}</strong>
            {draft !== undefined && <small>{t.draft}</small>}
            {attempt.maxScore ? <span>{attempt.score ?? 0} / {attempt.maxScore}</span> : null}
        </button>
        {expanded && <div className={styles.details}>
            {status === 'loading' && <p role="status">{intl.formatMessage({ id: 'lesson.loadingWork', defaultMessage: 'Loading the work' })}</p>}
            {work && <>
                <ol className={styles.answers}>
                    {lesson.content.comprehension_questions?.map((q, i) => {
                        const choice = work.answers.comprehension?.[i];
                        return answer(`quiz-${i}`, q.question, choice === undefined ? undefined : q.options[choice],
                            q.options[q.correct_index], choice === q.correct_index);
                    })}
                    {lesson.content.grammar_focus?.map((g, i) => {
                        const expected = g.exercise_answer?.trim();
                        if (!expected) return null;
                        const value = work.answers.grammar?.[i];
                        return answer(`grammar-${i}`, g.exercise_gap_fill, value, expected, value?.trim().toLowerCase() === expected.toLowerCase());
                    })}
                </ol>
                <label htmlFor={field}>{t.feedbackLabel}</label>
                <div className={base.field}>
                    <textarea id={field} rows={3} maxLength={2000} value={feedback} disabled={busy}
                        onChange={event => {
                            const value = event.target.value;
                            updateDraft(value === (work.feedback || '') ? undefined : value);
                            setStatus('idle');
                        }} />
                </div>
                <div className={styles.actions}>
                    <button type="button" className={base.boxButton} disabled={busy || draft === undefined} onClick={save}>
                        {!text && work.feedback ? t.clearFeedback : t.saveFeedback}
                    </button>
                    <small>{feedback.length} / 2000</small>
                </div>
                {status === 'saved' && <p role="status" className={styles.saved}>{text ? t.feedbackSaved : t.feedbackRemoved}</p>}
            </>}
            {status === 'failed' && <div role="alert" className={base.alert}>
                {t.failure} {!work && <button type="button" className={base.textButton} onClick={load}>{t.retry}</button>}
            </div>}
        </div>}
    </div>;
}

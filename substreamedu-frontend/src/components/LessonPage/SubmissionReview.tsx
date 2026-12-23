import React, { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { useTeacherCopy } from '../../locales/teacher';
import { AssignmentAttemptSummary, GroupService, StudentAttempt } from '../../services/GroupService';
import type { LessonResponse } from '../../services/LessonService';
import { Button, Skeleton, Textarea } from '../ui';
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

    function answer(prompt: string, value: string | undefined, expected: string, correct: boolean) {
        return <div className={styles.answer}>
            <strong>{prompt}</strong>
            <div>{t.studentAnswer} · <b>{value?.trim() || t.skipped}</b></div>
            {correct ? <span className={styles.correct}>{t.correct}</span> :
                <div>{t.correctAnswer} · <b>{expected}</b></div>}
        </div>;
    }

    return <div className={styles.row}>
        <button type="button" className={styles.toggle} aria-expanded={expanded} onClick={()=>{
            setExpanded(!expanded);
            if (!expanded && !work && status !== 'loading') void load();
        }}>
            {expanded ? <ChevronDown size={16} aria-hidden/> : <ChevronRight size={16} aria-hidden/>}
            <strong>{attempt.email || attempt.userId}</strong>
            {draft !== undefined && <small>{t.draft}</small>}
            <span>{attempt.score} / {attempt.maxScore}</span>
        </button>
        {expanded && <div className={styles.details}>
            {status === 'loading' && <Skeleton variant="card" />}
            {work && <>
                {lesson.content.comprehension_questions?.map((q,i)=>{
                    const choice = work.answers.comprehension?.[i];
                    return <div key={i}>{answer(q.question, choice === undefined ? undefined : q.options[choice],
                        q.options[q.correct_index], choice === q.correct_index)}</div>;
                })}
                {lesson.content.grammar_focus?.map((g,i)=>{
                    const expected = g.exercise_answer?.trim();
                    if (!expected) return null;
                    const value = work.answers.grammar?.[i];
                    return <div key={i}>{answer(g.exercise_gap_fill, value,
                        expected,
                        value?.trim().toLowerCase() === expected.toLowerCase())}</div>;
                })}
                <label>{t.feedbackLabel}
                    <Textarea rows={3} maxLength={2000} value={feedback} disabled={busy}
                        onChange={event => {
                            const value = event.target.value;
                            updateDraft(value === (work.feedback || '') ? undefined : value);
                            setStatus('idle');
                        }}/>
                </label>
                <div className={styles.actions}>
                    <Button disabled={busy || draft === undefined} onClick={save}>
                        {!text && work.feedback ? t.clearFeedback : t.saveFeedback}
                    </Button>
                    <small>{feedback.length} / 2000</small>
                </div>
                {status === 'saved' && <span role="status">{text ? t.feedbackSaved : t.feedbackRemoved}</span>}
            </>}
            {status === 'failed' && <div role="alert">{t.failure} {!work && <Button onClick={load}>{t.retry}</Button>}</div>}
        </div>}
    </div>;
}

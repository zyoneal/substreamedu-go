import React from 'react';
import { LessonQuestion } from '../../services/LessonService';
import { useTeacherCopy } from '../../locales/teacher';
import { Button, Input } from '../ui';
import styles from './LessonLibraryPage.module.css';

export function validQuestion(q: LessonQuestion) {
    const options = q.options.map(option => option.trim().toLowerCase());
    return q.question.trim() && options.length >= 2 && options.every(Boolean)
        && new Set(options).size === options.length && !!options[q.correct_index];
}

export function QuestionEditor({ questions, onChange, evidence, actions }: {
    actions?: (question: LessonQuestion, index: number) => React.ReactNode;
    evidence?: (question: LessonQuestion) => React.ReactNode;
    questions: LessonQuestion[]; onChange: (questions: LessonQuestion[]) => void;
}) {
    const t = useTeacherCopy();
    const update = (index: number, patch: Partial<LessonQuestion>) =>
        onChange(questions.map((q, i) => i === index ? { ...q, ...patch, cue_ref: undefined, source_type: "teaching_example" as const } : q));
    return <div className={styles.field}>
        {questions.map((q, i) => <fieldset key={i} className={styles.question}>
            <legend>{t.question} {i + 1}</legend>
            {evidence?.(q)}
            <Input aria-label={t.question} value={q.question} onChange={e => update(i, { question: e.target.value })} />
            {q.options.map((option, n) => <div key={n} className={styles.option}>
                <input type="radio" name={'correct-' + i} aria-label={t.correct + ' ' + (n + 1)}
                    checked={q.correct_index === n} onChange={() => update(i, { correct_index: n })} />
                <Input aria-label={t.answer + ' ' + (n + 1)} value={option}
                    onChange={e => update(i, { options: q.options.map((v, j) => j === n ? e.target.value : v) })} />
            </div>)}
            <Input aria-label={t.explanation} placeholder={t.explanation} value={q.explanation || ''}
                onChange={e => update(i, { explanation: e.target.value })} />
            {actions?.(q, i)}
            <Button type="button" variant="ghost" size="sm"
                onClick={() => onChange(questions.filter((_, j) => j !== i))}>{t.remove}</Button>
        </fieldset>)}
        <Button type="button" variant="secondary" onClick={() => onChange([...questions, {
            question: '', options: ['', ''], type: 'multiple-choice', correct_index: -1, explanation: '',
        }])}>{t.add}</Button>
    </div>;
}

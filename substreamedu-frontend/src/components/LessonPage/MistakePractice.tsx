import React, { useState } from 'react';
import { LessonQuestion } from '../../services/LessonService';
import { useStudioCopy } from '../../locales/lessonStudio';
import base from '../GroupsPage/GroupsPage.module.css';
import styles from './StudentLessonPage.module.css';

export function MistakePractice({ questions, answers }: {
  questions: LessonQuestion[];
  answers: Record<number, number>;
}) {
  const t = useStudioCopy();
  const [position, setPosition] = useState(-1);
  const [missed, setMissed] = useState<number[]>([]);
  const mistakes = questions.filter((q, i) => answers[i] !== q.correct_index);
  if (!mistakes.length) return null;
  if (position < 0) return <button type="button" className={base.boxButton} onClick={() => setPosition(0)}>{t.practice}</button>;
  const question = mistakes[position];
  if (!question) return <p role="status" className={styles.total}>{t.completed}</p>;
  return <section className={styles.question} aria-label={t.practice}>
    <p>{t.independent}</p>
    <h3>{position + 1} / {mistakes.length} · {question.question}</h3>
    {question.cue_ref && <details key={position}>
      <summary>{t.hintLine}</summary>
      <p>{question.cue_ref.quote}</p>
    </details>}
    <div key={position} className={styles.options}>
      {question.options.map((option, index) => (
        <button key={index} className={styles.option} data-state={missed.includes(index) ? 'wrong' : undefined} type="button" disabled={missed.includes(index)}
          onClick={() => {
            if (index === question.correct_index) {
              setMissed([]);
              setPosition(position + 1);
            } else setMissed([...missed, index]);
          }}><span className={styles.letter} aria-hidden="true">{String.fromCharCode(65 + index)}</span><span>{option}</span></button>
      ))}
    </div>
    {!!missed.length && <p role="status">{t.again}</p>}
  </section>;
}

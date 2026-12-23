import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import type { LessonPlan, LessonGrammarPoint, LessonQuestion } from '../../services/LessonService';
import { useStudioCopy, useGapHint } from '../../locales/lessonStudio';
import { Button, Input } from '../ui';
import { grammarClue, grammarHint } from './grammar.logic';
import styles from './StudentLessonPage.module.css';

type Exercise = LessonQuestion | LessonGrammarPoint;

export function practiceItems(content: LessonPlan, quiz: Record<number, number>, grammar: Record<number, string>): Exercise[] {
  const questions = (content.comprehension_questions || []).filter((q, i) =>
    q.options?.[q.correct_index]?.trim() && quiz[i] !== q.correct_index);
  const gaps = (content.grammar_focus || []).filter((g, i) =>
    g.exercise_answer?.trim() && g.exercise_gap_fill?.split('___').length === 2 &&
    grammar[i]?.trim().toLowerCase() !== g.exercise_answer.trim().toLowerCase());
  return [...questions, ...gaps];
}

function ExerciseCard({ item, next, last }: { item: Exercise; next: () => void; last: boolean }) {
  const t = useStudioCopy();
  const [tried, setTried] = useState<number[]>([]);
  const [answer, setAnswer] = useState('');
  const [checked, setChecked] = useState(false);
  const [hint, setHint] = useState(false);
  const question = 'options' in item ? item : null;
  const gap = 'exercise_answer' in item ? item : null;
  const expected = gap?.exercise_answer.trim() || '';
  const placeholder = useGapHint(expected.split(/\s+/).length);
  const correct = question ? tried.includes(question.correct_index)
    : checked && answer.trim().toLowerCase() === expected.toLowerCase();
  const check = () => { if (answer.trim()) setChecked(true); };

  return <section className={styles.sectionBlock}>
    {question && <>
      <h2 className={styles.quizQuestionTitle}>{question.question}</h2>
      {question.cue_ref?.quote && <details><summary>{t.hintLine}</summary><p>{question.cue_ref.quote}</p></details>}
      <div className={styles.optionsContainer}>
        {question.options.map((option, i) => (
          <button key={i} type="button" disabled={correct || tried.includes(i)}
            className={[styles.quizOptionItem, tried.includes(i) && styles.optionDisabled,
              tried.includes(i) && (i === question.correct_index ? styles.quizOptionCorrect : styles.quizOptionIncorrect)
            ].filter(Boolean).join(' ')}
            onClick={()=>setTried([...tried,i])}>{option}</button>
        ))}
      </div>
    </>}
    {gap && <>
      <h2 className={styles.quizQuestionTitle}>{t.grammar_focus}</h2>
      <p>{t.grammarTask}</p>
      <p className={styles.grammarClue}>{t[grammarClue(gap)]}</p>
      <p className={styles.clipPrompt}>{gap.exercise_gap_fill.split('___')[0]}
        <strong className={styles.blank}>{correct ? expected : hint ? grammarHint(expected) : '___'}</strong>
        {gap.exercise_gap_fill.split('___')[1]}</p>
      <div className={styles.clipActions}>
        <Input aria-label={t.grammarExercise} placeholder={placeholder} value={answer} disabled={correct}
          autoComplete="off" spellCheck={false}
          onChange={e=>{setAnswer(e.target.value); setChecked(false);}}
          onKeyDown={e=>{if (e.key === 'Enter' && !e.nativeEvent.isComposing) check();}}/>
        {!correct && <>
          <Button onClick={check} disabled={!answer.trim()}>{t.check}</Button>
          <Button variant="secondary" aria-pressed={hint} onClick={()=>setHint(!hint)}>{t.grammarHint}</Button>
        </>}
      </div>
      {checked && !correct && <details><summary>{t.revealGap}</summary>{expected}</details>}
    </>}
    <div role="status">
      {correct ? <div className={styles.explanationBox}>
        <strong>{t.gapCorrect}</strong>
        {(question?.explanation || gap?.rule) && <p>{question?.explanation || gap?.rule}</p>}
      </div> : (checked || tried.length > 0) && <p>{t.again}</p>}
    </div>
    {correct && <Button className={styles.practiceLink} onClick={next}>{last ? t.practiceFinish : t.practiceNext}</Button>}
  </section>;
}

export function HomeworkPractice({ title, items, back }: { title: string; items: Exercise[]; back: string }) {
  const t = useStudioCopy();
  const [index, setIndex] = useState(0);
  const item = items[index];
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus(); }, [index]);
  return <main className={styles.pageContainer}>
    <div className={styles.practiceWrapper}>
      <div className={styles.headerTop}>
        <Button asChild variant="ghost" size="sm">
          <Link to={back} replace><ArrowLeft size={16} aria-hidden/>{t.practiceBack}</Link>
        </Button>
        <span className={styles.timeBadge}>{title}</span>
      </div>
      <h1 ref={heading} tabIndex={-1} className={styles.title}>
        {item ? t.practice + ' · ' + (index + 1) + ' / ' + items.length : t.completed}
      </h1>
      <p className={styles.summary}>{t.independent}</p>
      {item ? <ExerciseCard key={index} item={item} next={()=>setIndex(index+1)} last={index===items.length-1}/>
        : <Button className={styles.practiceLink} onClick={()=>setIndex(0)}>{t.practiceRepeat}</Button>}
    </div>
  </main>;
}

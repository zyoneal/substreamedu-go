import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import type { LessonPlan, LessonGrammarPoint, LessonQuestion } from '../../services/LessonService';
import { useStudioCopy, useGapHint } from '../../locales/lessonStudio';
import base from '../GroupsPage/GroupsPage.module.css';
import { grammarClue, grammarHint } from './grammar.logic';
import { Book } from './room/Book';
import room from './room/LessonRoom.module.css';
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

  return <section className={styles.question}>
    {question && <>
      <h2>{question.question}</h2>
      {question.cue_ref?.quote && <details><summary>{t.hintLine}</summary><p>{question.cue_ref.quote}</p></details>}
      <div className={styles.options}>
        {question.options.map((option, i) => (
          <button key={i} type="button" disabled={correct || tried.includes(i)}
            className={styles.option} data-state={!tried.includes(i) ? undefined : i === question.correct_index ? 'right' : 'wrong'}
            onClick={()=>setTried([...tried,i])}><span className={styles.letter} aria-hidden="true">{String.fromCharCode(65 + i)}</span><span>{option}</span></button>
        ))}
      </div>
    </>}
    {gap && <>
      <h2>{t.grammar_focus}</h2>
      <p>{t.grammarTask}</p>
      <p className={styles.grammarClue}>{t[grammarClue(gap)]}</p>
      <p className={styles.clipPrompt}>{gap.exercise_gap_fill.split('___')[0]}
        <strong className={styles.blank} data-full={correct}>{correct ? expected : hint ? grammarHint(expected) : '___'}</strong>
        {gap.exercise_gap_fill.split('___')[1]}</p>
      <div className={styles.clipActions}>
        <input className={styles.answer} aria-label={t.grammarExercise} placeholder={placeholder} value={answer} disabled={correct}
          autoComplete="off" spellCheck={false}
          onChange={e=>{setAnswer(e.target.value); setChecked(false);}}
          onKeyDown={e=>{if (e.key === 'Enter' && !e.nativeEvent.isComposing) check();}}/>
        {!correct && <>
          <button type="button" className={styles.check} onClick={check} disabled={!answer.trim()}>{t.check}</button>
          <button type="button" className={base.textButton} aria-pressed={hint} onClick={()=>setHint(!hint)}>{t.grammarHint}</button>
        </>}
      </div>
      {checked && !correct && <details><summary>{t.revealGap}</summary>{expected}</details>}
    </>}
    <div role="status">
      {correct ? <div className={styles.explanation}>
        <strong>{t.gapCorrect}</strong>
        {(question?.explanation || gap?.rule) && <p>{question?.explanation || gap?.rule}</p>}
      </div> : (checked || tried.length > 0) && <p>{t.again}</p>}
    </div>
    {correct && <button type="button" className={base.boxButton} onClick={next}>{last ? t.practiceFinish : t.practiceNext}</button>}
  </section>;
}

export function HomeworkPractice({ title, items, back }: { title: string; items: Exercise[]; back: string }) {
  const t = useStudioCopy();
  const [index, setIndex] = useState(0);
  const item = items[index];
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus(); }, [index]);
  return <main className={`${base.page} ${room.page} ${styles.page} ${styles.practice}`}>
    <div className={base.panel}>
      <Link to={back} replace className={`${base.textButton} ${room.backLink}`}><ArrowLeft size={18} aria-hidden="true" />{t.practiceBack}</Link>
      <h1 ref={heading} tabIndex={-1}>
        {item ? t.practice + ' · ' + (index + 1) + ' / ' + items.length : t.completed}
      </h1>
      <p className={base.legend}>{t.independent}</p>
      {/* Every mistake is a layer: the solved ones are painted. */}
      <div className={`${room.pile} ${room.beside}`} aria-hidden="true">
        {items.slice(0, 6).map((_, place) => {
          const from = Math.min(Math.max(0, index - 3), Math.max(0, items.length - 6));
          const number = from + place;
          return <Book key={number} index={place} title={String(number + 1)} thick={46} marked={number < index} out={number === index} />;
        })}
      </div>
    </div>
    <div className={styles.exercise}>
      <p className={styles.facts}>{title}</p>
      {item ? <ExerciseCard key={index} item={item} next={()=>setIndex(index+1)} last={index===items.length-1}/>
        : <button type="button" className={base.boxButton} onClick={()=>setIndex(0)}>{t.practiceRepeat}</button>}
    </div>
  </main>;
}

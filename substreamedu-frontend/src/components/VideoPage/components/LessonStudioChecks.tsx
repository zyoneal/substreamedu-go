import React, { useEffect, useRef, useState } from 'react';
import { useStudioCopy } from '../../../locales/lessonStudio';
import { LessonQuestion, LessonService, QuestionResult, QuestionTask } from '../../../services/LessonService';
import { Button } from '../../ui';
import { validQuestion } from '../../LessonPage/QuestionEditor';
import { timeLabel } from './LessonStudio.logic';
import styles from './LessonStudioModal.module.css';

type Source = Pick<QuestionTask, 'subtitles' | 'level' | 'focus'>;
type Check = {
  result?: QuestionResult;
  candidate?: LessonQuestion;
  error?: 'unavailable' | 'unchanged';
};

export function useQuestionChecks(open: boolean) {
  const t = useStudioCopy();
  const source = useRef<Source>();
  const revision = useRef(0);
  const [pending, setPending] = useState<{ question: LessonQuestion; action: QuestionTask['action'] }>();
  const [checks, setChecks] = useState<Map<LessonQuestion, Check>>(new Map());

  // Closing a studio during a review must not publish a hidden draft.
  useEffect(() => () => { revision.current++; }, [open]);

  const update = (question: LessonQuestion, patch: Check) => {
    setChecks(previous => new Map(previous).set(question, { ...previous.get(question), ...patch }));
  };

  // Any edit can change the list of excluded questions. Never offer a stale candidate.
  const reset = (next?: Source, retained: LessonQuestion[] = []) => {
    if (next) source.current = next;
    revision.current++;
    setChecks(previous => {
      const kept = new Map<LessonQuestion, Check>();
      for (const q of retained) {
        const result = previous.get(q)?.result;
        if (result) kept.set(q, { result });
      }
      return kept;
    });
  };

  const run = async (action: QuestionTask['action'], item: LessonQuestion, questions: LessonQuestion[]) => {
    if (!source.current || pending || !validQuestion(item)) return;
    const start = revision.current;
    setPending({ question: item, action });
    update(item, { candidate: undefined, error: undefined, ...(action === 'review' && { result: undefined }) });
    try {
      const result = await LessonService.questionTask({
        ...source.current, action, question: item.question, options: item.options,
        correct_index: item.correct_index,
        exclude: action === 'replace' ? questions.filter(q => q !== item).map(q => q.question) : undefined,
      });
      if (start !== revision.current) return;
      if (action === 'review') {
        update(item, { result });
        return result;
      }
      else if (result.status === 'verified' && result.replacement && validQuestion(result.replacement)) {
        update(item, { candidate: result.replacement });
      } else update(item, { error: 'unchanged' });
    } catch {
      if (start === revision.current) update(item, { error: action === 'review' ? 'unavailable' : 'unchanged' });
    } finally {
      setPending(undefined);
    }
  };

  const reviewAll = async (questions: LessonQuestion[]) => {
    const start = revision.current;
    let verified = true;
    for (let i = 0; i < questions.length; i++) {
      const q = questions[i];
      const result = checks.get(q)?.result ?? await run('review', q, questions);
      if (start !== revision.current) return null;
      if (result?.status !== 'verified') verified = false;
      if (!result) break; // Avoid a burst of retries during an outage.
    }
    return verified;
  };

  const actions = (item: LessonQuestion, questions: LessonQuestion[], accept: (next: LessonQuestion) => void, locked: boolean) => {
    const { result, candidate, error } = checks.get(item) || {};
    const working = pending?.question === item ? pending.action : undefined;
    const disabled = !!pending || locked || !validQuestion(item);
    return <>
      <div className={styles.row}>
        <Button type="button" size="sm" variant="secondary" disabled={disabled}
          onClick={() => run('review', item, questions)}>{working === 'review' ? t.checking : t.check}</Button>
        <Button type="button" size="sm" variant="secondary" disabled={disabled}
          onClick={() => run('replace', item, questions)}>{working === 'replace' ? t.preparing : t.suggest}</Button>
      </div>
      {error && <div role="alert">{t[error]}</div>}
      {result && <div role="status" className={styles.note}>
        <strong>{t[result.status]}</strong>
        {result.evidence && result.evidence.quote !== item.cue_ref?.quote &&
          <p>{timeLabel(result.evidence.start_sec)} · {result.evidence.quote}</p>}
      </div>}
      {candidate && <section className={styles.item}>
        <strong>{candidate.question}</strong>
        <ol>{candidate.options.map((text, i) => <li key={i}>
          {String.fromCharCode(65 + i)}. {i === candidate.correct_index ? <b>{text} · {t.verified}</b> : text}
        </li>)}</ol>
        <p>{candidate.explanation}</p>
        {candidate.cue_ref && <p>{timeLabel(candidate.cue_ref.start_sec)} · {candidate.cue_ref.quote}</p>}
        <div className={styles.row}>
          <Button type="button" size="sm" disabled={locked || !!pending} onClick={() => accept(candidate)}>{t.accept}</Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => update(item, { candidate: undefined })}>{t.keep}</Button>
        </div>
      </section>}
    </>;
  };

  // The server can re-evaluate after the short-lived verification cache expires.
  const applyRejection = (error: unknown, questions: LessonQuestion[]) => {
    const issue = (error as {response?: {data?: {data?: {number?: number; status?: string}}}})?.response?.data?.data;
    if (!issue?.number) return false;
    const item = questions[issue.number - 1];
    if (!item) return false;
    const status = issue.status;
    if (status === 'unavailable') update(item, { result: undefined, error: 'unavailable' });
    else if (status === 'unsupported' || status === 'ambiguous' || status === 'mismatch') {
      update(item, { result: { status }, error: undefined });
    } else return false;
    return true;
  };

  const needsReview = (q: LessonQuestion) => {
    const check = checks.get(q);
    return check?.error === 'unavailable' || (!!check?.result && check.result.status !== 'verified');
  };

  return { reset, actions, reviewAll, pending, needsReview, applyRejection, source };
}

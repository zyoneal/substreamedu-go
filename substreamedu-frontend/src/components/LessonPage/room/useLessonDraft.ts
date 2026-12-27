import { useState } from 'react';
import { LessonPlan, LessonResponse, LessonService } from '../../../services/LessonService';
import { useQuestionChecks } from '../../VideoPage/components/LessonStudioChecks';
import { useTeacherCopy } from '../../../locales/teacher';
import { lessonEvidence, reviewLines } from '../lessonReview.logic';
import { validQuestion } from '../QuestionEditor';

export interface LessonFields {
  readonly title: string;
  readonly level: string;
  readonly summary: string;
  readonly homework: string;
  readonly vocabulary: LessonPlan['vocabulary'];
  readonly speaking: readonly string[];
  readonly questions: LessonPlan['comprehension_questions'];
  /** The text the answers are checked against. It is never published. */
  readonly source: string;
}

const fieldsOf = ({ title, target_level, content }: LessonResponse, source: string): LessonFields => ({
  title,
  level: target_level || 'B1',
  summary: content?.summary || '',
  homework: content?.homework_idea || '',
  vocabulary: content?.vocabulary ? [...content.vocabulary] : [],
  speaking: content?.speaking_prompts ? [...content.speaking_prompts] : [],
  questions: (content?.comprehension_questions || []).map(question => ({ ...question, options: question.options || [] })),
  source,
});

/** A lesson that is being changed: nothing reaches the students before it is saved. */
export function useLessonDraft(onSaved: (preserved: boolean) => Promise<void>) {
  const t = useTeacherCopy();
  const [lesson, setLesson] = useState<LessonResponse | null>(null);
  const [fields, setFields] = useState<LessonFields | null>(null);
  const [changed, setChanged] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const checks = useQuestionChecks(Boolean(lesson));

  const open = (next: LessonResponse) => {
    const source = lessonEvidence(next.content);
    checks.reset({ subtitles: reviewLines(source), level: next.target_level || 'B1' });
    setLesson(next);
    setFields(fieldsOf(next, source));
    // A lesson without an id exists only here.
    setChanged(!next.id);
    setError(null);
  };
  const close = () => { setLesson(null); setFields(null); setChanged(false); };

  const change = (part: Partial<LessonFields>) => {
    if (!fields) return;
    const next = { ...fields, ...part };
    if (part.source !== undefined || part.level !== undefined) checks.reset({ subtitles: reviewLines(next.source), level: next.level });
    if (part.questions) checks.reset(undefined, part.questions);
    setError(null);
    setChanged(true);
    setFields(next);
  };

  const result: LessonResponse | null = lesson && fields && {
    ...lesson,
    title: fields.title.trim(),
    target_level: fields.level,
    content: {
      ...lesson.content,
      title: fields.title.trim(),
      level: fields.level,
      summary: fields.summary.trim(),
      homework_idea: fields.homework.trim(),
      vocabulary: fields.vocabulary.filter(({ word }) => word.trim()),
      speaking_prompts: fields.speaking.map(prompt => prompt.trim()).filter(Boolean),
      comprehension_questions: fields.questions,
    },
  };

  const validate = () => {
    const problem = !result?.title ? t.title : !fields?.questions.every(validQuestion) ? t.invalid : null;
    setError(problem);
    return !problem;
  };

  const save = async () => {
    if (saving || checks.pending || !result || !fields || !validate()) return;
    const { questions } = fields;
    if (questions.length && !fields.source.trim()) {
      setError(t.reviewHelp);
      return;
    }
    setSaving(true);
    try {
      const { id, title, target_level, media_source, youtube_id, content } = result;
      if (!await checks.reviewAll(questions)) return;
      const payload = {
        title, target_level, media_source, youtube_id, content,
        review_source: questions.length ? checks.source.current?.subtitles : undefined,
      };
      const saved = id ? await LessonService.updateLesson(id, payload) : await LessonService.saveLesson(payload);
      await onSaved(Boolean(id) && saved.id !== id);
    } catch (reason) {
      if (!checks.applyRejection(reason, questions)) setError(t.failure);
    } finally {
      setSaving(false);
    }
  };

  return { lesson, fields, changed, saving, error, checks, result, open, close, change, validate, save };
}

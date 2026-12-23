import { constants } from '../../constants/constants';
import type { LessonResponse } from '../../services/LessonService';

export interface HomeworkDraft {
  quiz: Record<number, number>;
  grammar: Record<number, string>;
  listening: Record<number, string>;
  notes: Record<number, string>;
}

export const emptyDraft = (): HomeworkDraft => ({ quiz: {}, grammar: {}, listening: {}, notes: {} });

export function draftKey(assignmentId: string, lessonId: string) {
  const user = localStorage.getItem(constants.userId);
  if (!user || user === 'undefined' || user === 'null') throw new Error('Missing account');
  return 'homework:v1:' + JSON.stringify([user, assignmentId, lessonId]);
}

export function readDraft(key: string, lesson: LessonResponse, clips: number) {
  const raw = localStorage.getItem(key);
  if (!raw) return;
  const data = JSON.parse(raw);
  const { comprehension_questions: quiz, grammar_focus, speaking_prompts } = lesson.content;
  const draft = emptyDraft();
  for (const [k, value] of Object.entries(data.quiz ?? {})) {
    const index = Number(k);
    if (String(index) === k && typeof value === 'number' && Number.isInteger(value) &&
        quiz?.[index]?.options?.[value] !== undefined) draft.quiz[index] = value;
  }
  const limits = { grammar: grammar_focus?.length || 0, listening: clips, notes: speaking_prompts?.length || 0 };
  for (const field of ['grammar', 'listening', 'notes'] as const) {
    for (const [k, value] of Object.entries(data[field] ?? {})) {
      const index = Number(k);
      if (String(index) === k && Number.isInteger(index) && index >= 0 &&
          index < limits[field] && typeof value === 'string') draft[field][index] = value;
    }
  }
  return draft;
}

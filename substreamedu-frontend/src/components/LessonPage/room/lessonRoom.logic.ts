import type { LessonPlan, LessonResponse } from '../../../services/LessonService';

const lengthOf = (text: string) => Array.from(text).length;

export interface SpineSize {
  /** On a wide spine. On a narrow one everything that is not short takes two lines. */
  readonly lines: 1 | 2;
  readonly short: boolean;
  readonly one: number;
  readonly two: number;
}

/** Letters of a title on the spine, in widths of the book. The level stands on the right, so only a part of the spine is free. */
export function spineSize(title: string): SpineSize {
  const length = Math.max(1, lengthOf(title));
  const longest = Math.max(...title.split(/\s+/).map(lengthOf));
  const fit = (letters: number) => 0.8 / (Math.max(longest, letters) * 0.46);
  return { lines: length > 34 ? 2 : 1, short: length <= 16, one: fit(length), two: fit(Math.ceil(length / 2) + longest / 3) };
}

const THINNEST = 58;
const THICKEST = 112;

/** The more there is in a part of a lesson or in the whole lesson, the thicker it is, in pixels. */
export const thickness = (items: number, perItem = 1.4) =>
  Math.round(Math.min(THICKEST, THINNEST + Math.max(0, items) * perItem));

export function lessonSize(content?: Partial<LessonPlan>): number {
  const count = (list?: readonly unknown[] | null) => list?.length ?? 0;
  return count(content?.vocabulary) + 2 * (count(content?.comprehension_questions) + count(content?.grammar_focus) + count(content?.speaking_prompts));
}

/** Books in a pile are not equally long and do not lie edge to edge. Percent of the width of the pile. */
const LENGTHS = [94, 88, 92, 84, 90, 86];
const SHIFTS = [0, 3, 1, 5, 2, 4];
export const lying = (index: number) => ({ length: LENGTHS[index % LENGTHS.length], shift: SHIFTS[(index * 5) % SHIFTS.length] });

export function findLessons(lessons: readonly LessonResponse[], query: string, level: string): LessonResponse[] {
  const text = query.trim().toLowerCase();
  return lessons.filter(lesson => (level === 'ALL' || (lesson.target_level || 'B1') === level)
    && (!text || lesson.title.toLowerCase().includes(text) || (lesson.media_source || '').toLowerCase().includes(text)));
}

/** A part of the answers from 0 to 1. */
export const share = (done: number, all: number) => (all > 0 ? Math.min(1, Math.max(0, done / all)) : 0);

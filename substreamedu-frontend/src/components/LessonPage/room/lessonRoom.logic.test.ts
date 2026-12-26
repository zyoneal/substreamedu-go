import type { LessonPlan, LessonResponse } from '../../../services/LessonService';
import { findLessons, lessonSize, lying, share, spineSize, thickness } from './lessonRoom.logic';

it('makes a larger lesson thicker, but never too thin to read or thicker than the screen allows', () => {
  expect(thickness(0)).toBe(thickness(-3));
  expect(thickness(20)).toBeGreaterThan(thickness(5));
  expect(thickness(10000)).toBe(thickness(5000));
  expect(lessonSize(undefined)).toBe(0);
  expect(lessonSize({ vocabulary: null, comprehension_questions: [{}] } as unknown as LessonPlan)).toBe(2);
});

it('keeps every title inside its spine', () => {
  for (const title of ['A', 'Friends: The One Where Ross Is Fine', 'w'.repeat(120), 'The Long Conversation About Everything That Happened Yesterday']) {
    const { lines, one, two } = spineSize(title);
    const longest = Math.max(...title.split(' ').map(word => word.length));
    expect(longest * 0.46 * Math.max(one, two)).toBeLessThanOrEqual(0.8001);
    if (lines === 1) expect(title.length * 0.46 * one).toBeLessThanOrEqual(0.8001);
  }
});

it('never lets a book stick out of the pile', () => {
  for (let index = 0; index < 40; index++) expect(lying(index).length + lying(index).shift).toBeLessThanOrEqual(97);
});

it('finds lessons by title, source and level', () => {
  const lessons = [
    { id: 'a', title: 'Coffee', target_level: 'B1', media_source: 'YouTube' },
    { id: 'b', title: 'Tea', target_level: '', media_source: '' },
    { id: 'c', title: 'Milk', target_level: 'C1', media_source: 'Song' },
  ] as LessonResponse[];
  const ids = (query: string, level = 'ALL') => findLessons(lessons, query, level).map(({ id }) => id);
  expect(ids('')).toEqual(['a', 'b', 'c']);
  expect(ids(' youtube ')).toEqual(['a']);
  expect(ids('', 'B1')).toEqual(['a', 'b']);
  expect(ids('milk', 'B1')).toEqual([]);
});

it('counts a share without dividing by zero', () => {
  expect([share(0, 0), share(1, 2), share(5, 2)]).toEqual([0, 0.5, 1]);
});

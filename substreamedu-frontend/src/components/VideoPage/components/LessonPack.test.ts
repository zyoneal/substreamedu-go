import { buildPack, defaultSize, scenesFor } from './LessonPack.logic';
import { listeningTasks } from '../../LessonPage/listening.logic';
import { LessonService, LessonPlan } from '../../../services/LessonService';
import { reviewContext } from './LessonStudio.logic';
jest.mock('../../../services/LessonService');

const film = Array.from({ length: 1350 }, (_, i) => ({
  start: i * 4,
  end: i * 4 + 3,
  text: 'We chose option ' + i + ' today.',
}));
const run = LessonService.generateLesson as jest.Mock;
const draft = (i: number) => {
  const ref = { cue_index: 0, start_sec: film[i].start, end_sec: film[i].end, quote: film[i].text };
  return {
    title: 'Scene',
    summary: 'Objective',
    level: 'B1',
    estimated_time_min: 15,
    vocabulary: ['option ' + i, 'We chose'].map((word) => ({
      word,
      definition: 'choice',
      timestamp_sec: ref.start_sec,
      context: ref.quote,
      cefr: 'B1',
      cue_ref: ref,
    })),
    grammar_focus: [],
    speaking_prompts: ['Discuss ' + i],
    homework_idea: 'Write ' + i,
    comprehension_questions: [
      {
        question: 'Which option ' + i + '?',
        type: 'multiple-choice',
        correct_index: 0,
        options: ['option ' + i, 'Other'],
        explanation: 'Choice',
        cue_ref: ref,
      },
    ],
  } as LessonPlan;
};
const request = { title: 'Film', language: 'en', target_level: 'B1', subtitles: film };
beforeEach(() => run.mockReset());
it('scales by duration and preserves complete local turns', () => {
  expect(defaultSize(film)).toBe('extended');
  expect(defaultSize(film.slice(0, 60))).toBe('express');
  expect(
    ['express', 'standard', 'extended', 'pack'].map((size) => scenesFor(film, size as 'express').length),
  ).toEqual([1, 4, 10, 12]);
  const scenes = scenesFor(film, 'extended');
  expect(scenes[0].start).toBeLessThan(135);
  expect(scenes[9].start).toBeGreaterThan(1200);
  for (const scene of scenes) {
    expect(scene.lines.length).toBeLessThanOrEqual(90);
    expect(scene.lines).toEqual(film.slice(scene.start, scene.start + scene.lines.length));
  }
});
it('merges unique phrases, preserves later evidence and reports failed scenes', async () => {
  run
    .mockImplementation(async ({ subtitles }) => draft(film.indexOf(subtitles[0])))
    .mockRejectedValueOnce(Error());
  const result = await buildPack(request, 'extended', new AbortController().signal, jest.fn());
  expect(result.missed).toBe(1);
  expect(result.plan.vocabulary).toHaveLength(10);
  expect(result.plan.estimated_time_min).toBe(90);
  const qs = result.plan.comprehension_questions;
  expect(qs).toHaveLength(9);
  const review = reviewContext(film, qs);
  qs.forEach((q) => expect(review).toContain(film[q.cue_ref!.cue_index]));
  expect(listeningTasks(result.plan).length).toBeGreaterThanOrEqual(5);
});
it('stops scheduling scenes on cancellation', async () => {
  const controller = new AbortController();
  run.mockImplementation(async () => {
    controller.abort();
    return draft(1);
  });
  await expect(buildPack(request, 'extended', controller.signal, jest.fn())).rejects.toThrow();
  expect(run.mock.calls.length).toBeLessThanOrEqual(2);
});

function graded(i: number, ...grades: string[]) {
  const plan = draft(i);
  plan.vocabulary = grades.map((cefr, j) => ({
    ...plan.vocabulary[0],
    word: 'phrase ' + i + ' ' + j,
    cefr,
  }));
  return plan;
}

it('selects 10 B2 and 2 C1 across scenes, excluding easier and unrelated grades', async () => {
  run.mockImplementation(async ({ subtitles }) =>
    graded(film.indexOf(subtitles[0]), 'B1', 'A2', 'C1', 'B2', 'B2', 'B2', 'C2'),
  );
  const { plan } = await buildPack(
    { ...request, target_level: 'B2' },
    'standard',
    new AbortController().signal,
    jest.fn(),
  );
  expect(plan.vocabulary.map((v) => v.cefr).sort()).toEqual([...Array(10).fill('B2'), 'C1', 'C1']);
  expect(run).toHaveBeenCalledTimes(4);
  expect(run.mock.calls[0][0].custom_focus).toMatch(/B2.*C1/);
});

it('looks for more target phrases in unused dialogue and keeps original evidence', async () => {
  run.mockImplementation(async ({ subtitles }) => graded(film.indexOf(subtitles[0]), 'B2', 'B1', 'A2'));
  const { plan } = await buildPack(
    { ...request, target_level: 'B2' },
    'standard',
    new AbortController().signal,
    jest.fn(),
  );
  expect(run).toHaveBeenCalledTimes(6);
  const lines = run.mock.calls.flatMap(([req]) => req.subtitles);
  expect(new Set(lines).size).toBe(lines.length);
  expect(plan.vocabulary).toHaveLength(6);
  plan.vocabulary.forEach((v) => {
    expect(v.cefr).toBe('B2');
    expect(film[v.cue_ref!.cue_index].text).toBe(v.context);
  });
});

it.each(['B2', 'C2'])('filters even a single scene at %s without relabelling', async (level) => {
  run.mockResolvedValue(graded(0, 'A2', 'B1', 'C1', level, ''));
  const { plan } = await buildPack(
    { ...request, target_level: level, subtitles: film.slice(0, 15) },
    'express',
    new AbortController().signal,
    jest.fn(),
  );
  expect(plan.vocabulary.map((v) => v.cefr)).toEqual([level]);
});

it('does not spend extra requests after a quota error', async () => {
  run.mockRejectedValueOnce({ response: { status: 429 } }).mockResolvedValue(graded(0, 'B1'));
  await buildPack(request, 'standard', new AbortController().signal, jest.fn());
  expect(run).toHaveBeenCalledTimes(2);
});

it('marks an empty filtered vocabulary as incomplete while keeping questions', async () => {
  run.mockResolvedValue({
    ...graded(0, 'A2', 'B1', 'C1'),
    draft_status: { is_partial: false, grounded_quote_count: 4 },
  });
  const { plan } = await buildPack(
    { ...request, target_level: 'B2' },
    'express',
    new AbortController().signal,
    jest.fn(),
  );
  expect(plan.vocabulary).toEqual([]);
  expect(plan.draft_status).toMatchObject({
    is_partial: true,
    incomplete_sections: ['vocabulary', 'grammar_focus'],
    grounded_quote_count: 1,
  });
  expect(plan.comprehension_questions).toHaveLength(1);
});

it('fills unavailable stretch slots with the target level and keeps teacher focus', async () => {
  run.mockImplementation(async ({ subtitles }) => graded(film.indexOf(subtitles[0]), 'B2', 'B2', 'B2'));
  const { plan } = await buildPack(
    { ...request, target_level: 'B2', custom_focus: 'travel' },
    'standard',
    new AbortController().signal,
    jest.fn(),
  );
  expect(plan.vocabulary.map((v) => v.cefr)).toEqual(Array(12).fill('B2'));
  expect(run.mock.calls[0][0].custom_focus).toMatch(/travel.*conditional.*Debate/);
});

it.each(['express', 'standard'] as const)('removes fragments before selecting %s grammar', async (size) => {
  run.mockResolvedValue({
    ...draft(0),
    grammar_focus: ["___ it's Summer.", '___ this, if, um, you-', 'It was late, ___ we stayed.'].map(
      (exercise_gap_fill) => ({
        exercise_gap_fill,
        pattern: 'Contrast',
        exercise_answer: 'but',
        rule: 'Contrast',
        example_from_video: exercise_gap_fill.replace('___', 'but'),
      }),
    ),
  });
  const { plan } = await buildPack(request, size, new AbortController().signal, jest.fn());
  expect(plan.grammar_focus.map((g) => g.exercise_gap_fill)).toEqual(['It was late, ___ we stayed.']);
});

import { readFileSync } from 'fs';
import { join } from 'path';
import type { AssignmentItem, GroupMemberProgress } from '../../../services/GroupService';
import { picture } from './boardPicture.logic';
import { classPhoto, endOfDay, homeworkCrowd, isOverdue, nextHomework, parseWordLines, toCsv } from './classroom.logic';

const member = (userId: string, totalWords = 0, role: 'teacher' | 'student' = 'student') => ({ userId, role, totalWords } as GroupMemberProgress);
const task = (more: Partial<AssignmentItem>) => more as AssignmentItem;

describe('class photo', () => {
  it('puts the teacher first and the taller students behind', () => {
    const students = Array.from({ length: 12 }, (_, index) => member(`s${index}`, (index * 7) % 12 * 10));
    const { people, more } = classPhoto([member('t', 0, 'teacher'), ...students], 't', true);
    expect(more).toBe(0);
    expect(people[0]).toMatchObject({ who: 'you', row: 0, column: 0 });
    const tall = people.slice(1).map(person => person.tall);
    expect(tall).toEqual([...tall].sort((a, b) => a - b));
    expect(new Set(people.map(({ row, column }) => `${row}/${column}`)).size).toBe(13);
  });

  it('always finds a place for the visitor in a large class', () => {
    const { people, more } = classPhoto([member('t', 0, 'teacher'), ...Array.from({ length: 99 }, (_, index) => member(`s${index}`))], 's98', false);
    expect(people).toHaveLength(36);
    expect(more).toBe(64);
    expect(people.filter(({ who }) => who === 'you')).toHaveLength(1);
    expect(people.filter(({ who }) => who === 'teacher')).toHaveLength(1);
  });

  it('stands without words and without people', () => {
    expect(classPhoto([member('s')], null, true).people[0].tall).toBeCloseTo(0.65);
    expect(classPhoto([], null, true)).toEqual({ people: [], more: 0 });
  });
});

describe('homework', () => {
  it('shows who has finished in full and who has started in part', () => {
    const attempts = ['completed', 'opened', 'not_started'].map((status, index) => ({ userId: `${index}`, email: '', status }));
    expect(homeworkCrowd(task({ attempts: attempts as AssignmentItem['attempts'] }), true).people.map(({ tall }) => tall > 0.5)).toEqual([true, false]);
    expect(homeworkCrowd(task({ completedCount: 40, openedCount: 2 }), true)).toMatchObject({ more: 18 });
    expect(homeworkCrowd(task({}), false).people).toEqual([]);
    expect(homeworkCrowd(task({ myAttempt: attempts[0] as AssignmentItem['myAttempt'] }), false).people).toMatchObject([{ who: 'you' }]);
  });

  it('chooses the nearest unfinished deadline', () => {
    const list = [task({ id: 'none' }), task({ id: 'late', dueAt: '2027-02-01' }), task({ id: 'soon', dueAt: '2027-01-01' }),
      task({ id: 'done', dueAt: '2026-01-01', myAttempt: { userId: '', email: '', status: 'completed' } })];
    expect(nextHomework(list)?.id).toBe('soon');
    expect(nextHomework(list.slice(0, 1))?.id).toBe('none');
    expect(nextHomework([list[3]])).toBeUndefined();
  });

  it('is overdue only when it is not finished', () => {
    const now = Date.parse('2026-12-26');
    expect(isOverdue({ dueAt: '2026-12-25' }, now)).toBe(true);
    expect(isOverdue({ dueAt: '2026-12-25', myAttempt: { userId: '', email: '', status: 'completed' } }, now)).toBe(false);
    expect(isOverdue({}, now)).toBe(false);
  });

  it('is due at the end of the day', () => {
    expect(new Date(endOfDay('2027-01-10') as string).getHours()).toBe(23);
    expect(endOfDay('')).toBeUndefined();
  });
});

it('reads words line by line', () => {
  expect(parseWordLines('well-known - відомий\n\n brew | заварювати\nbarista\n - x')).toEqual([
    { text: 'well-known', translation: 'відомий' }, { text: 'brew', translation: 'заварювати' }, { text: 'barista', translation: '' }, { text: '- x', translation: '' },
  ]);
});

it('writes a table that a spreadsheet does not run', () => {
  expect(toCsv([['a,b', 'say "hi"'], ['=1+1', -2]])).toBe('"a,b","say ""hi"""\n\'=1+1,-2');
});

describe('picture of the whiteboard', () => {
  it('frames everything that is drawn', () => {
    const { box, shapes } = picture([
      { type: 'rectangle', x: 10, y: 10, width: 20, height: 20 },
      { type: 'line', x: 0, y: 0, width: 50, height: 5, points: [[0, 0], [-50, 5]] },
      { type: 'text', x: 0, y: 30, width: 40, height: 20, text: 'Hi\nyou' },
      { type: 'rectangle', x: 900, y: 900, width: 9, height: 9, isDeleted: true },
      { type: 'image', x: 900, y: 900, width: 9, height: 9 },
    ]);
    expect(shapes.map(({ type }) => type)).toEqual(['rectangle', 'path', 'text']);
    expect(box).toEqual([-56, -6, 102, 62]);
    expect(shapes[2].lines).toEqual(['Hi', 'you']);
  });

  it('takes only plain colors and survives broken elements', () => {
    const { shapes } = picture([{ type: 'rectangle', strokeColor: 'url(https://example.com)', backgroundColor: '#ffc9c9' }, { type: 'freedraw', points: [null, [NaN, 1]] }, {}]);
    expect(shapes[0]).toMatchObject({ stroke: 'currentColor', fill: '#ffc9c9' });
    expect(shapes[1].path).toBe('M0.0 1.0');
    expect(picture([])).toEqual({ box: [0, 0, 1, 1], shapes: [] });
  });
});

it('keeps the name and two lines of numbers of a member on the bench', () => {
  const css = readFileSync(join(__dirname, 'Classroom.module.css'), 'utf8');
  const rule = (selector: string) => {
    const start = css.indexOf(`.plaque.plaque[data-about='person'] > ${selector} {`);
    expect(start).toBeGreaterThan(-1);
    return css.slice(start, css.indexOf('}', start));
  };
  // Letters are measured in heights of the bench.
  const letters = (text: string) => Number(text.match(/var\(--bench\) \* ([\d.]+)/)?.[1]);
  const facts = rule('.facts');
  const numbers = 2 * letters(facts) * Number(facts.match(/line-height: ([\d.]+)/)?.[1]);
  expect(letters(rule(':first-child')) + numbers).toBeLessThan(0.95);
  expect(2 * letters(rule("[data-lines='2']")) + numbers).toBeLessThan(0.95);
});

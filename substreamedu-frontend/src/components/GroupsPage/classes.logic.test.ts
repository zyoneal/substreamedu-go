import { readFileSync } from 'fs';
import { join } from 'path';
import { columnsFor, crowdOf, nameSize } from './classes.logic';

describe('people on a bench', () => {
  it('shows every member of a usual class, the teacher first and the visitor once', () => {
    const { people, more } = crowdOf(14, 'student', 3);
    expect(people).toHaveLength(14);
    expect(more).toBe(0);
    expect(people.filter(({ who }) => who === 'you')).toHaveLength(1);
    expect(people[0].who).toBe('teacher');
    expect(crowdOf(14, 'teacher', 3).people[0].who).toBe('you');
  });

  it('never puts two people on one place', () => {
    for (let members = 1; members <= 40; members += 1) {
      const { people } = crowdOf(members, 'teacher', 1);
      expect(new Set(people.map(({ row, column }) => `${row}:${column}`)).size).toBe(people.length);
    }
  });

  it('counts those who found no place and keeps a page with many classes light', () => {
    expect(crowdOf(62, 'student', 1)).toMatchObject({ more: 26 });
    expect(crowdOf(30, 'teacher', 100).people).toHaveLength(6);
    expect(crowdOf(0, 'teacher', 1).people).toHaveLength(1);
  });

  it('keeps everybody inside the bench', () => {
    const crowds = [crowdOf(62, 'student', 1), crowdOf(3, 'teacher', 1)];
    const columns = columnsFor(crowds);
    crowds.forEach(({ people }) => people.forEach(({ column }) => expect(column + 1).toBeLessThanOrEqual(columns)));
  });
});

it('writes a long name in two lines and smaller', () => {
  expect(nameSize('7-Б').lines).toBe(1);
  const long = nameSize('Intermediate conversation practice for software developers');
  expect(long.lines).toBe(2);
  expect(long.size).toBeLessThan(nameSize('Speaking club').size);
});

it('hides the tallest member inside the bench until it stands up', () => {
  const css = readFileSync(join(__dirname, 'GroupsPage.module.css'), 'utf8');
  const number = (pattern: RegExp) => Number(css.match(pattern)?.[1]);
  // Everything is measured in heights of the row.
  const bench = number(/--bench: calc\(var\(--height\) \* ([\d.]+)\)/);
  const person = number(/--p: min\(.*calc\(var\(--height\) \* ([\d.]+)\)\)/);
  const body = number(/--high: calc\(var\(--p\) \* ([\d.]+)/);
  const head = number(/--w3: calc\(var\(--p\) \* ([\d.]+)\); bottom/);
  const [, sink, squash] = (css.match(/translateY\(calc\(var\(--bench\) \* ([\d.]+)\)\) scaleY\(([\d.]+)\)/) ?? []).map(Number);
  const tallest = Math.max(...crowdOf(36, 'teacher', 1).people.map(({ tall }) => tall));
  expect(sink).toBeLessThan(1);
  expect((body * tallest + head) * person * squash).toBeLessThan(bench * sink);
});

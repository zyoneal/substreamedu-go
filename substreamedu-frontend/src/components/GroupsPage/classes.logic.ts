import type { GroupRole, LearningGroup } from '../../services/GroupService';

export const CEFR_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const;

export type FilterTab = 'all' | GroupRole;

/** What is written on a bench and who stands on it. */
export interface Bench {
  readonly id: string;
  readonly name: string;
  readonly level?: string;
  readonly role?: GroupRole;
  readonly members: number;
}

export interface Person {
  /** Counted from the left, in persons. Every other row stands between the people before it. */
  readonly column: number;
  /** 0 is the row in front. */
  readonly row: number;
  readonly who: 'you' | 'teacher' | 'student';
  /** People are not equally tall. */
  readonly tall: number;
}

export interface Crowd {
  readonly people: readonly Person[];
  /** Members who found no place on the bench. */
  readonly more: number;
}

const FEWEST = 6;
const MOST = 36;
/** So many people on the whole page are still drawn without a stutter. */
const ON_PAGE = 360;
const HEIGHTS = [1, 0.9, 1.06, 0.95, 1.1, 0.87, 1.02];

const rowsFor = (people: number) => (people <= 5 ? 1 : people <= 14 ? 2 : 3);

/** The teacher is always the first in the front row; a student stands beside the teacher. */
export function crowdOf(members: number, role: GroupRole | undefined, benches: number): Crowd {
  const all = Math.max(1, Math.floor(members) || 1);
  const places = Math.min(MOST, Math.max(FEWEST, Math.floor(ON_PAGE / Math.max(1, benches))));
  const shown = Math.min(all, places);
  const perRow = Math.ceil(shown / rowsFor(shown));
  const you = role === 'student' && shown > 1 ? 1 : 0;
  const people = Array.from({ length: shown }, (_, index): Person => {
    const row = Math.floor(index / perRow);
    return {
      row,
      column: (index % perRow) + (row % 2) * 0.5,
      who: index === you ? 'you' : index === 0 ? 'teacher' : 'student',
      tall: index === 0 ? 1.2 : HEIGHTS[(index * 3 + row) % HEIGHTS.length] + row * 0.1,
    };
  });
  return { people, more: all - shown };
}

/** As many places in a row as the largest class needs, so that people are equally large on every bench. */
export const columnsFor = (crowds: readonly Crowd[]): number =>
  Math.max(6, ...crowds.map(({ people, more }) => Math.ceil(Math.max(...people.map(({ column }) => column)) + 1 + (more ? 2 : 0))));

export const benchOf = ({ id, name, targetLevel, myRole, memberCount }: LearningGroup): Bench =>
  ({ id, name, level: targetLevel || 'B1', role: myRole, members: memberCount });

const lengthOf = (text: string) => Array.from(text).length;

/** The largest letters, in widths of the bench, that keep the name inside `lines` lines; words are never broken by it. */
export function nameSize(name: string): { readonly lines: 1 | 2; readonly size: number } {
  const length = Math.max(1, lengthOf(name));
  const lines = length > 24 ? 2 : 1;
  const longest = Math.max(...name.split(/\s+/).map(lengthOf));
  // A line of a balanced pair is a little longer than a half.
  const perLine = Math.max(longest, lines === 2 ? Math.ceil(length / 2) + longest / 3 : length);
  return { lines, size: 0.92 / (perLine * 0.46) };
}

import type { AssignmentItem, AttemptStatus, GroupMemberProgress, WordSetItemInput } from '../../../services/GroupService';
import type { Crowd, Person } from '../classes.logic';

/** A member of the class as a figure in front of the board. */
export interface Classmate extends Person {
  readonly member: GroupMemberProgress;
}

const PLACES = 36;
const ROWS = [1, 0.92, 1.05, 0.97, 1.1, 0.88];
const rowsFor = (people: number) => (people <= 6 ? 1 : people <= 16 ? 2 : 3);

/**
 * Where everybody stands. The teacher is the first in front. A teacher sees who knows more words: the more words, the taller,
 * and the tall ones stand behind. A student does not know the numbers of the others, so there the heights mean nothing.
 */
export function classPhoto(members: readonly GroupMemberProgress[], me: string | null, measured: boolean): { readonly people: readonly Classmate[]; readonly more: number } {
  const teachers = members.filter(({ role }) => role === 'teacher');
  const students = members.filter(({ role }) => role !== 'teacher');
  const most = Math.max(1, ...students.map(({ totalWords }) => totalWords));
  // Whoever is looking always has a place.
  const seen = [...students.filter(({ userId }) => userId === me), ...students.filter(({ userId }) => userId !== me)]
    .slice(0, Math.max(0, PLACES - teachers.length));
  if (measured) seen.sort((a, b) => a.totalWords - b.totalWords);
  const all = [...teachers, ...seen].slice(0, PLACES);
  const perRow = Math.ceil(all.length / rowsFor(all.length));
  return {
    more: members.length - all.length,
    people: all.map((member, index) => {
      const row = Math.floor(index / perRow);
      const teacher = member.role === 'teacher';
      return {
        member,
        row,
        column: (index % perRow) + (row % 2) * 0.5,
        who: member.userId === me ? 'you' : teacher ? 'teacher' : 'student',
        tall: teacher ? 1.2 : measured ? 0.65 + 0.75 * Math.sqrt(member.totalWords / most) : ROWS[index % ROWS.length] + row * 0.1,
      };
    }),
  };
}

const CROWD = 24;

/** Who did the homework stands on it, who only began looks out of it. */
export function homeworkCrowd({ attempts, completedCount, openedCount, myAttempt }: AssignmentItem, isTeacher: boolean): Crowd {
  const count = (status: AttemptStatus, known?: number) => attempts?.length ? attempts.filter(attempt => attempt.status === status).length : known ?? 0;
  const done = isTeacher ? count('completed', completedCount) : Number(myAttempt?.status === 'completed');
  const begun = isTeacher ? count('opened', openedCount) : Number(myAttempt?.status === 'opened');
  const all = done + begun;
  const shown = Math.min(all, CROWD);
  const perRow = Math.ceil(shown / (shown <= 8 ? 1 : 2)) || 1;
  return {
    more: all - shown,
    people: Array.from({ length: shown }, (_, index): Person => {
      const row = Math.floor(index / perRow);
      return {
        row,
        column: (index % perRow) + (row % 2) * 0.5,
        who: isTeacher ? 'student' : 'you',
        tall: index < done ? ROWS[index % ROWS.length] + row * 0.1 : 0.3,
      };
    }),
  };
}

const time = (iso?: string) => (iso ? new Date(iso).getTime() : NaN);

export const isOverdue = ({ dueAt, myAttempt }: Pick<AssignmentItem, 'dueAt' | 'myAttempt'>, now = Date.now()): boolean =>
  myAttempt?.status !== 'completed' && time(dueAt) < now;

/** The homework a student should do now: the nearest deadline first, then the ones without a deadline. */
export function nextHomework(assignments: readonly AssignmentItem[]): AssignmentItem | undefined {
  const at = ({ dueAt }: AssignmentItem) => time(dueAt) || Infinity;
  return assignments.filter(({ myAttempt }) => myAttempt?.status !== 'completed')
    .reduce<AssignmentItem | undefined>((first, item) => (!first || at(item) < at(first) ? item : first), undefined);
}

/** The end of the chosen day where the teacher is. */
export function endOfDay(day: string): string | undefined {
  const end = day ? new Date(`${day}T23:59:59`) : null;
  return end && !Number.isNaN(end.getTime()) ? end.toISOString() : undefined;
}

/** "word - translation" on every line. */
export const parseWordLines = (raw: string): WordSetItemInput[] => raw.split('\n').map(line => line.trim()).filter(Boolean)
  .map(line => {
    const mark = line.match(/\s+[-—–]\s+|\s*\|\s*|\t/);
    if (mark?.index === undefined) return { text: line, translation: '' };
    return { text: line.slice(0, mark.index).trim(), translation: line.slice(mark.index + mark[0].length).trim() };
  })
  .filter(({ text }) => text);

export const wordKey = (text: string) => text.trim().toLowerCase();

export function toCsv(rows: readonly (readonly (string | number)[])[]): string {
  const cell = (value: string | number) => {
    let text = String(value ?? '');
    // A name that begins like a formula must stay a text in a spreadsheet.
    if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
    return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  return rows.map(row => row.map(cell).join(',')).join('\n');
}

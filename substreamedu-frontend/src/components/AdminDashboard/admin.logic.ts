import type { AnalyticsSummary } from '../../services/AdminService';
import type { Bench, Crowd } from '../GroupsPage/classes.logic';

/** So many figures stand for all visitors. */
export const FIGURES = 10;

/** In percent, or null when there is nothing to divide by. */
export const percent = (part: number, whole: number): number | null => (whole > 0 ? (part / whole) * 100 : null);

/** The figures of those who came this far. Whoever is there at all is shown by at least one. */
export function crowdOfShare(part: number, whole: number): Crowd {
  const share = whole > 0 ? Math.min(1, Math.max(0, part / whole)) : 0;
  const count = share > 0 ? Math.max(1, Math.round(share * FIGURES)) : 0;
  const heights = [1, 0.9, 1.06, 0.95, 1.1];
  return {
    people: Array.from({ length: count }, (_, column) => ({ column, row: 0, who: 'student' as const, tall: heights[column % heights.length] })),
    more: 0,
  };
}

export interface Step {
  readonly id: 'visitors' | 'player' | 'word' | 'saves';
  readonly count: number;
  readonly crowd: Crowd;
  /** Of the step before, in percent. */
  readonly rate: number | null;
}

/** From a visit to a saved word. */
export function stepsOf({ funnel }: AnalyticsSummary): readonly Step[] {
  const counts = [['visitors', funnel.totalVisitors], ['player', funnel.playerOpened], ['word', funnel.wordSelected], ['saves', funnel.wordSaved]] as const;
  return counts.map(([id, count], index) => ({
    id, count, crowd: crowdOfShare(count, funnel.totalVisitors), rate: index ? percent(count, counts[index - 1][1]) : null,
  }));
}

export const benchOfStep = ({ id }: Step, name: string): Bench => ({ id, name, members: 0 });

/** The numbers of the pages to offer, counted from 0; null is a gap. */
export function pagesAround(page: number, total: number): readonly (number | null)[] {
  const near = Array.from({ length: total }, (_, index) => index)
    .filter(index => index === 0 || index === total - 1 || Math.abs(index - page) <= 1);
  return near.flatMap((index, place) => (place && index - near[place - 1] > 1 ? [null, index] : [index]));
}

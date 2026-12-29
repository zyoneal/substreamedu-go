import { AnalyticsService } from './AnalyticsService';
import { constants } from '../constants/constants';
import { DictionaryService } from './DictionaryService';

export interface Review {
  id: number;
  reviewId: string;
  rating: 'remember' | 'forgot';
  expectedReviews: number;
  responseTimeMs: number;
}

export class ReviewStorageError extends Error {}
export class AccountChanged extends Error {}

function storage<T>(operation: () => T): T {
  try { return operation(); } catch { throw new ReviewStorageError(); }
}

export const account = () => storage(() => localStorage.getItem(constants.userId));
const prefix = (owner: string) => 'srs:reviews:v1:' + encodeURIComponent(owner) + ':';
const key = (owner: string, batch: Review[]) => prefix(owner) + batch[0].reviewId;

function check(owner: string) {
  if (!owner || owner !== account()) throw new AccountChanged();
}

export function pending(owner: string): Review[][] {
  check(owner);
  return storage(() => Object.keys(localStorage)
    .filter(k => k.startsWith(prefix(owner)))
    .map(k => localStorage.getItem(k))
    .filter((raw): raw is string => raw !== null)
    .map(raw => JSON.parse(raw)));
}

export function enqueue(owner: string, batch: Review[]) {
  check(owner);
  storage(() => localStorage.setItem(key(owner, batch), JSON.stringify(batch)));
}

export async function deliver(owner: string, batch: Review[]) {
  const repeat = new Set<number>();
  let conflict = false;
  let deadline: string | undefined;
  for (const { id, rating, responseTimeMs, reviewId, expectedReviews } of batch) {
    check(owner);
    if (navigator.onLine === false) throw Error('Offline');
    try {
      const receipt = await DictionaryService.reviewCard2Button(id, rating, responseTimeMs, { reviewId, expectedReviews });
      check(owner);
      AnalyticsService.trackReviewWord({ status: 'success', rating, reviewId });
      if (receipt.learningDue) {
        if (!deadline || Date.parse(receipt.learningDue) < Date.parse(deadline)) deadline = receipt.learningDue;
      } else if (rating === 'forgot' || receipt.repeatInSession) {
        // Older servers didn't supply a deadline.
        repeat.add(id);
      }
    } catch (error) {
      const response = (error as { response?: { status: number; data?: { code?: string } } })?.response;
      if (response?.status !== 409 || response.data?.code !== 'review_conflict') throw error;
      conflict = true;
    }
    check(owner);
  }
  const remove = () => {
    check(owner);
    storage(() => localStorage.removeItem(key(owner, batch)));
  };
  return { repeat, conflict, remove, deadline };
}

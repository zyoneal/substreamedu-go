import { deliver, enqueue, pending, Review, ReviewStorageError } from './reviewQueue';
import { AnalyticsService } from './AnalyticsService';
import { DictionaryService } from './DictionaryService';

jest.mock('./AnalyticsService', () => ({ AnalyticsService: { trackReviewWord: jest.fn() } }));
jest.mock('./DictionaryService', () => ({ DictionaryService: { reviewCard2Button: jest.fn() } }));
const send = DictionaryService.reviewCard2Button as jest.Mock;
const first: Review = { id: 1, rating: 'remember', expectedReviews: 0, responseTimeMs: 900, reviewId: 'a' };
const pair = [first, { ...first, id: 2, reviewId: 'b' }];
const conflict = { response: { status: 409, data: { code: 'review_conflict' } } };

beforeEach(() => {
  jest.clearAllMocks();
  localStorage.clear();
  localStorage.setItem('userId', 'alice');
  send.mockReset().mockResolvedValue({ repeatInSession: false });
});

it('replays the same pair after partial delivery and a lost response across midnight', async () => {
  enqueue('alice', pair);
  expect(send).not.toHaveBeenCalled();
  send.mockResolvedValueOnce({ repeatInSession: true }).mockRejectedValueOnce(Error('timeout'));
  await expect(deliver('alice', pair)).rejects.toThrow('timeout');
  const clock = jest.spyOn(Date, 'now').mockReturnValue(Date.now() + 86400000);
  try {
    expect(pending('alice')).toEqual([pair]);
    (await deliver('alice', pending('alice')[0])).remove();
    expect(send.mock.calls.slice(2)).toEqual(send.mock.calls.slice(0, 2));
    expect(pending('alice')).toEqual([]);
  } finally { clock.mockRestore(); }
});

it('isolates two tabs and retains conflicts until acknowledged, even on a partial failure', async () => {
  const other = [{ ...first, reviewId: 'c' }];
  enqueue('alice', pair);
  enqueue('alice', other);
  send.mockRejectedValueOnce(conflict).mockRejectedValueOnce(Error('offline'));
  await expect(deliver('alice', pair)).rejects.toThrow('offline');
  send.mockRejectedValueOnce(conflict);
  const result = await deliver('alice', pair);
  expect(pending('alice')).toHaveLength(2);
  expect(send).toHaveBeenCalledTimes(4);
  expect(result.conflict).toBe(true);
  result.remove();
  expect(pending('alice')).toEqual([other]);
});

it('stops mid-flight on account switch and preserves the old queue', async () => {
  enqueue('alice', pair);
  send.mockImplementationOnce(() => { localStorage.setItem('userId', 'bob'); return {}; });
  await expect(deliver('alice', pair)).rejects.toThrow();
  expect(send).toHaveBeenCalledTimes(1);
  expect(pending('bob')).toEqual([]);
  localStorage.setItem('userId', 'alice');
  expect(pending('alice')).toEqual([pair]);
});

it('reports unavailable storage without sending', () => {
  const write = jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw Error('quota'); });
  try {
    expect(() => enqueue('alice', pair)).toThrow(ReviewStorageError);
    expect(send).not.toHaveBeenCalled();
  } finally { write.mockRestore(); }
});

it('counts only confirmed members of a conflicted review pair', async () => {
  send.mockRejectedValueOnce(conflict);
  await deliver('alice', pair);
  expect(AnalyticsService.trackReviewWord).toHaveBeenCalledTimes(1);
  expect(AnalyticsService.trackReviewWord).toHaveBeenCalledWith({ reviewId: 'b', status: 'success', rating: 'remember' });
});

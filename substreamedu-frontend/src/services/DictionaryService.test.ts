jest.mock('axios', () => {
  const mAxios: any = {
    create: jest.fn(() => mAxios),
    get: jest.fn(),
    post: jest.fn(),
    interceptors: {
      request: { use: jest.fn() },
      response: { use: jest.fn() },
    },
  };
  return mAxios;
});

jest.mock('./AxiosService', () => ({
  __esModule: true,
  axiosService: {
    get: jest.fn(),
    post: jest.fn(),
  },
}));

import { DictionaryService } from './DictionaryService';
import { axiosService } from './AxiosService';

describe('DictionaryService & SRS Session Invariants', () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  it('distinguishes an unavailable dashboard from an empty account', async () => {
    jest.mocked(axiosService.get).mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ data: {} });
    await expect(DictionaryService.fetchDashboardStats()).rejects.toThrow();
    await expect(DictionaryService.fetchDashboardStats()).rejects.toThrow();
  });

  it('loads a bounded sample for the recall warm-up without fetching a whole dictionary', async () => {
    jest.mocked(axiosService.get).mockResolvedValueOnce({ data: { hasMore: true, nextCursor: 42, items: [
      { highlightedText: ' ', translatedText: 'empty' },
      { highlightedText: 'notice', translatedText: '', definition: 'to observe' },
    ] } });
    await expect(DictionaryService.fetchRecallPhrases()).resolves.toEqual({ phrases: [{ word: 'notice', answer: 'to observe' }], nextCursor: 42 });
    expect(axiosService.get).toHaveBeenCalledTimes(1);
    expect(axiosService.get).toHaveBeenCalledWith(expect.stringMatching(/items\/light\?limit=24$/));
  });

  it('uses the next cursor and rejects a page that would loop forever', async () => {
    jest.mocked(axiosService.get).mockResolvedValueOnce({ data: { items: [], hasMore: true, nextCursor: 42 } });
    await expect(DictionaryService.fetchRecallPhrases(42)).rejects.toThrow('Invalid recall cursor');
    expect(axiosService.get).toHaveBeenCalledWith(expect.stringMatching(/limit=24&cursor=42$/));
  });

  describe('review receipts', () => {
    const operation = { reviewId: 'r1', expectedReviews: 3 };
    const send = () => DictionaryService.reviewCard2Button(42, 'remember', 800, operation);

    it('posts the stable operation and accepts only the matching receipt', async () => {
      const post = axiosService.post as jest.Mock;
      post.mockResolvedValueOnce({ data: { reviewId: 'r1', totalReviews: 4, repeatInSession: true } });
      await expect(send()).resolves.toEqual({ repeatInSession: true });
      expect(post).toHaveBeenCalledWith('/api/dictionary/item/42/review-sync',
        { ...operation, rating: 'remember', responseTimeMs: 800 }, { timeout: 10000 });
    });

    it.each([
      { reviewId: 'other', totalReviews: 4, repeatInSession: true },
      { reviewId: 'r1', totalReviews: 3, repeatInSession: true },
      { reviewId: 'r1', totalReviews: 4 },
    ])('retains unconfirmed answers without falling back to a legacy endpoint', async data => {
      (axiosService.post as jest.Mock).mockResolvedValueOnce({ data });
      await expect(send()).rejects.toThrow('Unconfirmed review');
      expect(axiosService.post).toHaveBeenCalledTimes(1);
    });
  });

  describe('fetchDashboardStats', () => {
    it('correctly maps session breakdown fields from backend', async () => {
      const mockBackendStats = {
        totalWords: 150,
        newWords: 24,
        dueToday: 2,
        learningWords: 5,
        sessionCards: 50,
        sessionDueCards: 2,
        sessionNewCards: 48,
        sessionNewWords: 24,
      };

      (axiosService.get as jest.Mock).mockResolvedValueOnce({
        data: {
          data: mockBackendStats,
        },
      });

      const stats = await DictionaryService.fetchDashboardStats();

      expect(stats.sessionCards).toBe(50);
      expect(stats.sessionDueCards).toBe(2);
      expect(stats.sessionNewCards).toBe(48);
      expect(stats.sessionNewWords).toBe(24);
      expect(stats.dueToday).toBe(2);
    });

    it('provides resilient fallbacks if session metrics are missing from backend', async () => {
      const mockLegacyStats = {
        totalWords: 100,
        newWords: 10,
        dueToday: 4,
        learningWords: 2,
      };

      (axiosService.get as jest.Mock).mockResolvedValueOnce({
        data: mockLegacyStats,
      });

      const stats = await DictionaryService.fetchDashboardStats();

      expect(stats.dueToday).toBe(4);
      expect(stats.sessionDueCards).toBe(4);
      expect(stats.sessionNewCards).toBe(46);
      expect(stats.sessionCards).toBe(50);
      expect(stats.sessionNewWords).toBe(23);
    });

    it('correctly passes weekDays array from backend response', async () => {
      const mockWeekStats = {
        totalWords: 200,
        streakDays: 3,
        reviewedToday: false,
        weekDays: [true, false, false, false, false, false, false],
        upcomingDue: [4, 2, 8, 3, 1, 0, 7],
      };

      (axiosService.get as jest.Mock).mockResolvedValueOnce({
        data: {
          data: mockWeekStats,
        },
      });

      const stats = await DictionaryService.fetchDashboardStats();
      expect(stats.weekDays).toEqual([true, false, false, false, false, false, false]);
      expect(stats.reviewedToday).toBe(false);
      expect(stats.upcomingDue).toEqual(mockWeekStats.upcomingDue);
    });
  });

  describe('generateSessionSummary', () => {
    it('unwraps response.data.data when present', async () => {
      const mockSummary = {
        originalStory: 'Once upon a time in high school...',
        fluentStory: 'Once upon a time в старшей школе...',
        questions: ['Why was tenure important?'],
      };

      (axiosService.post as jest.Mock).mockResolvedValueOnce({
        data: {
          success: true,
          data: mockSummary,
        },
      });

      const result = await DictionaryService.generateSessionSummary(
        [{ word: 'tenure', meaning: 'permanent academic position' }],
        'en',
        'ru'
      );

      expect(result.originalStory).toBe(mockSummary.originalStory);
      expect(result.fluentStory).toBe(mockSummary.fluentStory);
      expect(result.questions).toEqual(mockSummary.questions);
    });

    it('handles direct response when not wrapped in data property', async () => {
      const mockSummary = {
        originalStory: 'Direct story...',
        fluentStory: 'Direct fluent story...',
        questions: ['Question 1?'],
      };

      (axiosService.post as jest.Mock).mockResolvedValueOnce({
        data: mockSummary,
      });

      const result = await DictionaryService.generateSessionSummary(
        [{ word: 'tenure', meaning: 'permanent academic position' }],
        'en',
        'ru'
      );

      expect(result.originalStory).toBe(mockSummary.originalStory);
      expect(result.fluentStory).toBe(mockSummary.fluentStory);
    });
  });
});

it('distinguishes a missing speech service from an evaluation timeout', async () => {
  jest.mocked(axiosService.post).mockRejectedValueOnce({response:{status:503}})
    .mockRejectedValueOnce({response:{status:504,data:{message:'Voice evaluation timed out.'}}});
  const evaluate = () => DictionaryService.evaluateVoiceSentence(new Blob(['audio']), [], 'en');
  await expect(evaluate()).rejects.toThrow('Speech recognition is unavailable');
  await expect(evaluate()).rejects.toThrow('Voice evaluation timed out.');
});

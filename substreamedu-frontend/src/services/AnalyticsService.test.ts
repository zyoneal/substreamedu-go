import { axiosService } from './AxiosService';
import { AnalyticsService } from './AnalyticsService';
import { urls } from '../constants/urls';

jest.mock('./AxiosService', () => ({
  axiosService: {
    post: jest.fn().mockResolvedValue({ data: { success: true } }),
    get: jest.fn().mockResolvedValue({ data: {} }),
  },
}));

describe('AnalyticsService (v2 Cohort Telemetry)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.clear();
    AnalyticsService.init();
  });

  it('tracks signup without email PII or client-supplied userId and attaches eventId & timezone', async () => {
    localStorage.setItem(
      'substreamedu_utm_params',
      JSON.stringify({ utm_source: 'telegram', utm_campaign: 'promo10' }),
    );

    AnalyticsService.trackSignup('google', 'private@user.com');

    expect(axiosService.post).toHaveBeenCalledTimes(1);
    const [url, payload] = (axiosService.post as jest.Mock).mock.calls[0];
    expect(url).toBe(urls.auth.events);
    expect(payload.event).toBe('signup');
    expect(payload.eventId).toEqual(expect.any(String));
    expect(payload.anonymousId).toEqual(expect.any(String));
    expect(payload.timezoneOffsetMin).toEqual(expect.any(Number));
    expect(payload.userId).toBeUndefined();
    expect(payload.properties.method).toBe('google');
    expect(payload.properties.utm_source).toBe('telegram');
    expect(payload.properties.utm_campaign).toBe('promo10');
    expect(payload.properties.email).toBeUndefined();
  });

  it('tracks open_player with format metadata and strips private videoUrl/videoTitle', async () => {
    AnalyticsService.trackOpenPlayer({
      source: 'youtube',
      videoUrl: 'https://youtube.com/watch?v=private123',
      videoTitle: 'Private Lecture',
      hasSubtitles: true,
    });

    const [, payload] = (axiosService.post as jest.Mock).mock.calls[0];
    expect(payload.event).toBe('open_player');
    expect(payload.properties.source).toBe('youtube');
    expect(payload.properties.format).toBe('youtube');
    expect(payload.properties.hasSubtitles).toBe(true);
    expect(payload.properties.videoUrl).toBeUndefined();
    expect(payload.properties.videoTitle).toBeUndefined();
    expect(payload.properties.url).toBeUndefined();
  });

  it('tracks select_word without sending personal text or sentences', async () => {
    AnalyticsService.trackSelectWord({
      text: 'call it a day',
      isSingleWord: false,
      sentence: "Let's call it a day.",
      source: 'My Private Film Title',
    });

    const [, payload] = (axiosService.post as jest.Mock).mock.calls[0];
    expect(payload.event).toBe('select_word');
    expect(payload.properties.isSingleWord).toBe(false);
    expect(payload.properties.source).toBe('content');
    expect(payload.properties.text).toBeUndefined();
    expect(payload.properties.sentence).toBeUndefined();
  });

  it('tracks save_word status without personal text, translation, or resourceName', async () => {
    AnalyticsService.trackSaveWord({
      text: 'flabbergasted',
      translation: 'ошеломлённый',
      resourceName: 'Private Book.epub',
      status: 'success',
    });

    const [, payload] = (axiosService.post as jest.Mock).mock.calls[0];
    expect(payload.event).toBe('save_word');
    expect(payload.properties.status).toBe('success');
    expect(payload.properties.text).toBeUndefined();
    expect(payload.properties.translation).toBeUndefined();
    expect(payload.properties.resourceName).toBeUndefined();
  });

  it('tracks confirmed review_word with deterministic reviewId dedup eventId', async () => {
    AnalyticsService.trackReviewWord({
      status: 'success',
      rating: 3,
      reviewId: 'rev-123',
    });

    const [, payload] = (axiosService.post as jest.Mock).mock.calls[0];
    expect(payload.event).toBe('review_word');
    expect(payload.eventId).toBe('rev_rev-123_success');
    expect(payload.properties.status).toBe('success');
    expect(payload.properties.rating).toBe(3);
    expect(payload.properties.reviewId).toBe('rev-123');
  });

  it('does not send client-side return_d2 on page opens', async () => {
    const yesterday = new Date(Date.now() - 26 * 60 * 60 * 1000);
    AnalyticsService.checkAndTrackReturnD2('u-d2-test', yesterday.toISOString());
    expect(axiosService.post).not.toHaveBeenCalled();
  });

  it('tracks onboarding hints with safe metadata only', async () => {
    AnalyticsService.trackOnboardingHintShown({ source: 'video_player' });
    AnalyticsService.trackOnboardingHintDismissed('selection');

    expect(axiosService.post).toHaveBeenCalledTimes(2);
    expect((axiosService.post as jest.Mock).mock.calls[0][1].event).toBe('onboarding_hint_shown');
    expect((axiosService.post as jest.Mock).mock.calls[1][1].event).toBe('onboarding_hint_dismissed');
  });

  it('identifies user without dispatching unwhitelisted events', async () => {
    AnalyticsService.identify('user-uuid-123', { role: 'USER' });
    expect(axiosService.post).not.toHaveBeenCalled();
  });
});

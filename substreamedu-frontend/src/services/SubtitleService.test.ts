import axios from 'axios';
import { axiosService } from './AxiosService';
import { SubtitleService } from './SubtitleService';

jest.mock('axios');
jest.mock('./AxiosService', () => ({
  axiosService: {
    get: jest.fn(),
    post: jest.fn(),
  },
}));

describe('SubtitleService.fetchSubtitlesForYoutubeWithStatus (P0-06)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('loads curated demo presets directly with source=demo and status=ready', async () => {
    (axios.get as jest.Mock).mockResolvedValueOnce({
      data: [{ id: 1, startTimeMs: 0, endTimeMs: 2000, text: 'Curated line' }],
    });

    const res = await SubtitleService.fetchSubtitlesForYoutubeWithStatus('hsUkTQ1YTOQ');
    expect(res.status).toBe('ready');
    expect(res.source).toBe('demo');
    expect(res.subtitles).toHaveLength(1);
    expect(axiosService.get).not.toHaveBeenCalled();
  });

  it('classifies 200 empty response with no_track header or legacy backend as no_track', async () => {
    (axiosService.get as jest.Mock).mockResolvedValueOnce({
      data: [],
      headers: {},
    });

    const res = await SubtitleService.fetchSubtitlesForYoutubeWithStatus('abcdefghijk');
    expect(res.status).toBe('no_track');
    expect(res.source).toBe('youtube');
    expect(res.retryable).toBe(false);
  });

  it('classifies 503 SUBTITLES_TRANSIENT_ERROR as retryable transient_error', async () => {
    (axiosService.get as jest.Mock).mockRejectedValueOnce({
      response: {
        status: 503,
        headers: { 'x-subtitle-status': 'transient_error' },
        data: { code: 'SUBTITLES_TRANSIENT_ERROR', retryable: true, message: 'Temporarily unavailable.' },
      },
    });

    const res = await SubtitleService.fetchSubtitlesForYoutubeWithStatus('abcdefghijk');
    expect(res.status).toBe('transient_error');
    expect(res.retryable).toBe(true);
    expect(res.message).toBe('Temporarily unavailable.');
  });

  it('classifies 422 SUBTITLES_PROCESSING_ERROR as non-retryable processing_error', async () => {
    (axiosService.get as jest.Mock).mockRejectedValueOnce({
      response: {
        status: 422,
        headers: { 'x-subtitle-status': 'processing_error' },
        data: { code: 'SUBTITLES_PROCESSING_ERROR', retryable: false, message: 'Corrupt XML.' },
      },
    });

    const res = await SubtitleService.fetchSubtitlesForYoutubeWithStatus('abcdefghijk');
    expect(res.status).toBe('processing_error');
    expect(res.retryable).toBe(false);
    expect(res.message).toBe('Corrupt XML.');
  });
});

import { axiosService } from './AxiosService';

export interface YoutubeVideoDto {
  videoId: string;
  title: string;
  description: string;
  thumbnailUrl: string;
}

const YT_ID_BODY = /^[A-Za-z0-9_-]{11}$/;
const PLAIN_WORD = /^[A-Za-z][a-z]{10}$/;
const titleCache = new Map<string, Promise<string | null>>();

export const extractRawYouTubeId = (raw?: string | null): string | null => {
  const trimmed = (raw || '').trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('yt:')) {
    const id = trimmed.slice(3).trim();
    return YT_ID_BODY.test(id) ? id : null;
  }
  if (YT_ID_BODY.test(trimmed) && !PLAIN_WORD.test(trimmed)) {
    return trimmed;
  }
  return null;
};

export const YouTubeService = {
  async getVideoInfo(videoId: string): Promise<YoutubeVideoDto> {
    try {
      const response = await axiosService.get<YoutubeVideoDto>('/api/youtube/info', {
        params: { videoId },
      });
      return response.data;
    } catch (error) {
      console.error('Failed to fetch YouTube video info:', error);
      throw error;
    }
  },

  async resolveTitleIfYouTubeId(raw: string): Promise<string> {
    const videoId = extractRawYouTubeId(raw);
    if (!videoId) {
      return raw;
    }

    let pending = titleCache.get(videoId);
    if (!pending) {
      pending = YouTubeService.getVideoInfo(videoId)
        .then((info) => (info?.title || '').trim() || null)
        .catch(() => {
          titleCache.delete(videoId); // a one-off failure must not stick until reload
          return null;
        });
      titleCache.set(videoId, pending);
    }

    const resolved = await pending;
    return resolved || raw;
  },
};
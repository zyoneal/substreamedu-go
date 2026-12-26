import { useState, useEffect, useCallback } from 'react';
import { ONBOARDING_PRESETS } from '../constants/onboardingPresets';
import { CURATED_VIDEOS } from '../constants/curatedVideos';
import { validateYouTubeUrl } from '../utils/youtubeValidation';

export interface RecentVideo {
  id: string;
  name: string;
  date: string;
  videoUrl: string;
  thumbnailUrl?: string;
  currentTime?: number;
  duration?: number;
}

const RECENT_VIDEOS_KEY = 'recentVideos';
const MAX_RECENT_VIDEOS = 4;
/** Seconds by the id of our own video. Apart from the history: a demo there is offered as the visitor's own video (ADR-089). */
const PICK_PLACES_KEY = 'pickPlaces';
export type PickPlaces = Readonly<Record<string, number>>;

/** The demo always starts from the beginning and leaves no place behind. */
export const isDemoPage = (): boolean =>
  ['/youtube-demo', '/demo', '/movies'].includes(window.location.pathname)
  || new URLSearchParams(window.location.search).get('onboarding') === 'true';

function storedPlaces(): PickPlaces {
  try {
    return JSON.parse(localStorage.getItem(PICK_PLACES_KEY) || '{}') || {};
  } catch {
    return {};
  }
}

const isDemoPresetUrl = (url: string): boolean => {
  if (!url) return false;
  return ONBOARDING_PRESETS.some(preset => preset.url === url) || url.includes('hsUkTQ1YTOQ');
};

// Only update a history entry the user still has. Never add a demo or a local file.
export function saveRecentPosition(videoUrl: string, seconds: number, duration: number, isDemo = false) {
  if (!Number.isFinite(seconds) || seconds < 0 || !Number.isFinite(duration) || duration <= 0) return;
  const place = seconds >= duration - 1 ? 0 : Math.floor(seconds);
  try {
    const { videoId } = validateYouTubeUrl(videoUrl);
    const pick = !isDemo && videoId && CURATED_VIDEOS.find(({ url }) => validateYouTubeUrl(url).videoId === videoId);
    if (pick) localStorage.setItem(PICK_PLACES_KEY, JSON.stringify({ ...storedPlaces(), [pick.id]: place }));

    const videos: RecentVideo[] = JSON.parse(localStorage.getItem(RECENT_VIDEOS_KEY) || '[]');
    const video = videos.find(entry => entry.videoUrl === videoUrl);
    if (!video) return;
    video.currentTime = place;
    video.duration = duration;
    localStorage.setItem(RECENT_VIDEOS_KEY, JSON.stringify(videos));
  } catch {
    // A disabled or full browser store must not interrupt playback.
  }
}

// The player saves the position straight to the store, so every change starts from what is stored now.
function readRecentVideos(): RecentVideo[] {
  try {
    const videos: RecentVideo[] = JSON.parse(localStorage.getItem(RECENT_VIDEOS_KEY) || '[]');
    return videos.filter(video => !isDemoPresetUrl(video.videoUrl));
  } catch (error) {
    console.error('Failed to parse recent videos from localStorage', error);
    return [];
  }
}

function writeRecentVideos(videos: RecentVideo[]) {
  try {
    localStorage.setItem(RECENT_VIDEOS_KEY, JSON.stringify(videos));
  } catch (error) {
    console.error('Failed to save recent videos to localStorage', error);
  }
}

/** The list, adding, deleting, reading it again after a video was watched, and the places in our own videos. */
export const useRecentVideos = (): [RecentVideo[], (video: RecentVideo) => void, (videoId: string) => void, () => void, PickPlaces] => {
  const [recentVideos, setRecentVideos] = useState<RecentVideo[]>([]);
  const [pickPlaces, setPickPlaces] = useState<PickPlaces>({});

  const reloadRecentVideos = useCallback(() => {
    setRecentVideos(readRecentVideos());
    setPickPlaces(isDemoPage() ? {} : storedPlaces());
  }, []);
  useEffect(reloadRecentVideos, [reloadRecentVideos]);

  const addRecentVideo = useCallback((video: RecentVideo) => {
    if (isDemoPresetUrl(video.videoUrl)) return;
    const stored = readRecentVideos();
    const known = stored.find(entry => entry.videoUrl === video.videoUrl);
    const updated = [
      { ...video, currentTime: video.currentTime ?? known?.currentTime, duration: video.duration ?? known?.duration },
      ...stored.filter(entry => entry !== known),
    ].slice(0, MAX_RECENT_VIDEOS);
    writeRecentVideos(updated);
    setRecentVideos(updated);
  }, []);

  const deleteRecentVideo = useCallback((videoId: string) => {
    const updated = readRecentVideos().filter(video => video.id !== videoId);
    writeRecentVideos(updated);
    setRecentVideos(updated);
  }, []);

  return [recentVideos, addRecentVideo, deleteRecentVideo, reloadRecentVideos, pickPlaces];
};

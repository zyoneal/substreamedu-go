import { useState, useEffect, useCallback } from 'react';
import { ONBOARDING_PRESETS } from '../constants/onboardingPresets';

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

const isDemoPresetUrl = (url: string): boolean => {
  if (!url) return false;
  return ONBOARDING_PRESETS.some(preset => preset.url === url) || url.includes('hsUkTQ1YTOQ');
};

// Only update a history entry the user still has. Never add a demo or a local file.
export function saveRecentPosition(videoUrl: string, seconds: number, duration: number) {
  if (!Number.isFinite(seconds) || seconds < 0 || !Number.isFinite(duration) || duration <= 0) return;
  try {
    const videos: RecentVideo[] = JSON.parse(localStorage.getItem(RECENT_VIDEOS_KEY) || '[]');
    const video = videos.find(entry => entry.videoUrl === videoUrl);
    if (!video) return;
    video.currentTime = seconds >= duration - 1 ? 0 : Math.floor(seconds);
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

/** The list, adding, deleting, and reading it again after a video was watched. */
export const useRecentVideos = (): [RecentVideo[], (video: RecentVideo) => void, (videoId: string) => void, () => void] => {
  const [recentVideos, setRecentVideos] = useState<RecentVideo[]>([]);

  const reloadRecentVideos = useCallback(() => setRecentVideos(readRecentVideos()), []);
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

  return [recentVideos, addRecentVideo, deleteRecentVideo, reloadRecentVideos];
};

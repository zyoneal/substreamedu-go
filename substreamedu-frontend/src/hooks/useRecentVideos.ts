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

export const useRecentVideos = (): [RecentVideo[], (video: RecentVideo) => void, (videoId: string) => void] => {
  const [recentVideos, setRecentVideos] = useState<RecentVideo[]>([]);

  useEffect(() => {
    try {
      const storedVideos = localStorage.getItem(RECENT_VIDEOS_KEY);
      if (storedVideos) {
        const videos: RecentVideo[] = JSON.parse(storedVideos);
        const filtered = videos.filter(v => !isDemoPresetUrl(v.videoUrl));
        setRecentVideos(filtered);
        if (filtered.length !== videos.length) {
          localStorage.setItem(RECENT_VIDEOS_KEY, JSON.stringify(filtered));
        }
      }
    } catch (error) {
      console.error('Failed to parse recent videos from localStorage', error);
    }
  }, []);

  const addRecentVideo = useCallback((video: RecentVideo) => {
    if (isDemoPresetUrl(video.videoUrl)) {
      return;
    }
    setRecentVideos(prevVideos => {
      const updatedVideos = [video, ...prevVideos.filter(v => v.videoUrl !== video.videoUrl)].slice(0, MAX_RECENT_VIDEOS);
      try {
        localStorage.setItem(RECENT_VIDEOS_KEY, JSON.stringify(updatedVideos));
      } catch (error) {
        console.error('Failed to save recent videos to localStorage', error);
      }
      return updatedVideos;
    });
  }, []);

  const deleteRecentVideo = useCallback((videoId: string) => {
    setRecentVideos(prevVideos => {
      const updatedVideos = prevVideos.filter(v => v.id !== videoId);
      try {
        localStorage.setItem(RECENT_VIDEOS_KEY, JSON.stringify(updatedVideos));
      } catch (error) {
        console.error('Failed to save recent videos to localStorage', error);
      }
      return updatedVideos;
    });
  }, []);

  return [recentVideos, addRecentVideo, deleteRecentVideo];
};
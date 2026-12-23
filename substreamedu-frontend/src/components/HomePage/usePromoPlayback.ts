import { useEffect, useRef } from 'react';

export function usePromoPlayback() {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const video = ref.current;
    if (!video || typeof IntersectionObserver === 'undefined') return;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    let inView = false;
    let userPaused = false;
    let automaticPause = false;
    function sync() {
      if (!video) return;
      if (!inView || document.hidden) {
        if (!video.paused) {
          automaticPause = true;
          video.pause();
        }
      } else if (!userPaused && video.paused && !reduced?.matches && !connection?.saveData) {
        video.play()?.catch(() => { /* Native controls remain available. */ });
      }
    }
    const pause = () => {
      if (!automaticPause) userPaused = true;
      automaticPause = false;
    };
    const play = () => { userPaused = false; };
    const observer = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting && entry.intersectionRatio >= 0.35;
      sync();
    }, { threshold: [0, 0.35] });
    observer.observe(video);
    video.addEventListener('pause', pause);
    video.addEventListener('play', play);
    document.addEventListener('visibilitychange', sync);
    return () => {
      observer.disconnect();
      video.removeEventListener('pause', pause);
      video.removeEventListener('play', play);
      document.removeEventListener('visibilitychange', sync);
    };
  }, []);
  return ref;
}

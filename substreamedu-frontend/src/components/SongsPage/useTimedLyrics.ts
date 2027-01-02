import { useEffect, useState } from 'react';
import type { YouTubePlayer } from 'react-youtube';
import type { TimedLyrics } from '../../services/FreeLyricsService';
import { lineAt, versionFor } from './songs.logic';

/** YouTube tells the length only when the video has loaded. */
const LENGTH_MS = 300;
const CLOCK_MS = 100;

/** The timed text made for a recording as long as this video, or null. */
export function useTimedLyrics(player: YouTubePlayer | null, versions: readonly TimedLyrics[] | undefined): TimedLyrics | null {
  const [timed, setTimed] = useState<TimedLyrics | null>(null);
  useEffect(() => {
    setTimed(null);
    if (!player || !versions?.length) return;
    const look = () => {
      const length = player.getDuration?.();
      if (!length) return;
      window.clearInterval(timer);
      setTimed(versionFor(versions, length));
    };
    const timer = window.setInterval(look, LENGTH_MS);
    look();
    return () => window.clearInterval(timer);
  }, [player, versions]);
  return timed;
}

/** The line that is sung now, -1 before the first one. */
export function useSungLine(player: YouTubePlayer, lines: TimedLyrics['lines']): number {
  const [line, setLine] = useState(-1);
  useEffect(() => {
    const look = () => setLine(lineAt(lines, player.getCurrentTime?.() ?? 0));
    look();
    const timer = window.setInterval(look, CLOCK_MS);
    return () => window.clearInterval(timer);
  }, [player, lines]);
  return line;
}

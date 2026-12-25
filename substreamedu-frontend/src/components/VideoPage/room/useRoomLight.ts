import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

/** A short stop should not switch the light on and off. */
const LIGHT_MS = 350;
const IDLE_MS = 3000;

/** The light is out while the video plays and comes on when the visitor stops to study. The page header follows it (Header.module.css). */
export function useRoomLight(room: 'video' | 'film', studying: boolean, playing: boolean) {
  const [isLit, setIsLit] = useState(false);
  useEffect(() => {
    if (!studying) { setIsLit(false); return undefined; }
    const timer = window.setTimeout(() => setIsLit(true), LIGHT_MS);
    return () => window.clearTimeout(timer);
  }, [studying]);

  const [isAway, setIsAway] = useState(false);
  const timer = useRef(0);
  const wake = useCallback(() => {
    window.clearTimeout(timer.current);
    setIsAway(false);
    timer.current = window.setTimeout(() => setIsAway(true), IDLE_MS);
  }, []);
  // A key wakes the room too: the buttons have to be seen when the focus walks over them.
  useEffect(() => {
    wake();
    window.addEventListener('keydown', wake);
    return () => { window.removeEventListener('keydown', wake); window.clearTimeout(timer.current); };
  }, [wake]);
  const isIdle = isAway && playing;

  useLayoutEffect(() => {
    const root = document.documentElement;
    root.dataset.practiceRoom = 'dark';
    root.style.setProperty('--practice-room', isLit ? `var(--scene-${room}-room)` : `var(--scene-${room}-night)`);
    root.dataset.lights = isIdle ? 'out' : 'on';
    return () => {
      delete root.dataset.practiceRoom;
      delete root.dataset.lights;
      root.style.removeProperty('--practice-room');
    };
  }, [room, isLit, isIdle]);

  return { isLit, isIdle, wake };
}

import { useLayoutEffect } from 'react';

/** The room of the book, dark while nothing but the book is wanted. The page header follows it (Header.module.css). */
export function useReadingLight(isOut: boolean) {
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.dataset.practiceRoom = 'dark';
    root.dataset.lights = isOut ? 'out' : 'on';
    root.style.setProperty('--practice-room', isOut ? 'var(--scene-book-night)' : 'var(--scene-book-room)');
    return () => {
      delete root.dataset.practiceRoom;
      delete root.dataset.lights;
      root.style.removeProperty('--practice-room');
    };
  }, [isOut]);
}

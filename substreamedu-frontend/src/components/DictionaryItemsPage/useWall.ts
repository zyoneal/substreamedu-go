import { RefObject, useLayoutEffect, useRef, useState } from 'react';
import { prefersReducedMotion } from '../PhraseStage/usePhraseStage';
import { visibleRows, WallSize, wallSize } from './wall.logic';

const viewHeight = () => document.documentElement.clientHeight || window.innerHeight;

interface Wall extends WallSize { readonly room: number; readonly first: number; readonly last: number }

/** Follows the page scroll: which rows are near the window and from where the visitor looks at them. */
export function useWall(total: number, open: boolean): { wall: RefObject<HTMLUListElement>; view: Wall } {
  const wall = useRef<HTMLUListElement>(null);
  const [view, setView] = useState<Wall>(() => {
    const size = wallSize(window.innerWidth, viewHeight());
    const [first, last] = visibleRows(0, viewHeight(), size.pitch, total);
    return { ...size, room: 600, first, last };
  });

  useLayoutEffect(() => {
    const element = wall.current;
    if (!element) return undefined;
    let request = 0;
    const look = () => {
      request = 0;
      const height = viewHeight();
      const top = -element.getBoundingClientRect().top;
      const size = wallSize(window.innerWidth, height);
      const [first, last] = visibleRows(top, height, size.pitch, total);
      const room = element.clientWidth || 600;
      // The eye stays in the middle of the window, so the bars above show their undersides and the bars below their tops.
      element.style.setProperty('--eye', `${Math.round(top + height / 2)}px`);
      setView(old => (old.first === first && old.last === last && old.bar === size.bar && old.room === room
        ? old : { ...size, room, first, last }));
    };
    const plan = () => { request = request || requestAnimationFrame(look); };
    const lean = (event: PointerEvent) => {
      if (event.pointerType === 'mouse') element.style.setProperty('--lean', (event.clientX / window.innerWidth * 2 - 1).toFixed(2));
    };
    const still = prefersReducedMotion();
    look();
    window.addEventListener('scroll', plan, { passive: true });
    window.addEventListener('resize', plan);
    if (!still) window.addEventListener('pointermove', lean, { passive: true });
    const sizes = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(plan);
    sizes?.observe(element);
    return () => {
      cancelAnimationFrame(request);
      window.removeEventListener('scroll', plan);
      window.removeEventListener('resize', plan);
      window.removeEventListener('pointermove', lean);
      sizes?.disconnect();
    };
  }, [total, open]);

  return { wall, view };
}

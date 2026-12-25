import { PointerEvent, RefObject, useCallback, useEffect, useRef } from 'react';
import type { PhraseStageEngine } from '../../PhraseStage/stage';
import { PULL, pullAnswer } from './room.logic';

const DEADZONE = 6;

interface Pull { id: number; x: number; y: number; lastX: number; lastTime: number; speed: number; active: boolean }

interface Options {
  page: RefObject<HTMLElement>;
  engine: RefObject<PhraseStageEngine | null>;
  enabled: boolean;
  /** A short press without a drag. */
  onTap?: () => void;
  onPull: (direction: -1 | 1) => void;
}

/** Drags the phrase sideways: the sculpture follows the finger, --pull (-1..1) lights up the matching answer. */
export function usePull({ page, engine, enabled, onTap, onPull }: Options) {
  const pull = useRef<Pull | null>(null);
  const show = useCallback((distance: number | null) => {
    engine.current?.lean(distance === null ? null : -Math.max(-1.1, Math.min(1.1, distance / 260)));
    page.current?.style.setProperty('--pull', Math.max(-1, Math.min(1, (distance || 0) / PULL)).toFixed(3));
  }, [engine, page]);
  const cancel = useCallback(() => {
    if (!pull.current) return;
    pull.current = null;
    show(null);
  }, [show]);

  useEffect(() => { if (!enabled) cancel(); }, [enabled, cancel]);
  useEffect(() => {
    window.addEventListener('blur', cancel);
    return () => window.removeEventListener('blur', cancel);
  }, [cancel]);

  return {
    onPointerDown(event: PointerEvent<HTMLElement>) {
      if (!enabled || pull.current || (event.pointerType === 'mouse' && event.button !== 0)) return;
      pull.current = { id: event.pointerId, x: event.clientX, y: event.clientY, lastX: event.clientX, lastTime: event.timeStamp, speed: 0, active: false };
    },
    onPointerMove(event: PointerEvent<HTMLElement>) {
      const drag = pull.current;
      if (!drag || drag.id !== event.pointerId) return;
      // The button was released outside the window.
      if (event.pointerType === 'mouse' && event.buttons === 0) { cancel(); return; }
      const dx = event.clientX - drag.x;
      const dy = event.clientY - drag.y;
      if (!drag.active) {
        if (Math.hypot(dx, dy) < DEADZONE) return;
        if (Math.abs(dy) > Math.abs(dx) * 1.35) { pull.current = null; return; } // Scrolling.
        drag.active = true;
        try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* The drag still works inside the element. */ }
      }
      const seconds = Math.max(1, event.timeStamp - drag.lastTime) / 1000;
      drag.speed = drag.speed * 0.5 + (event.clientX - drag.lastX) / seconds * 0.5;
      drag.lastX = event.clientX;
      drag.lastTime = event.timeStamp;
      show(dx);
    },
    onPointerUp(event: PointerEvent<HTMLElement>) {
      const drag = pull.current;
      if (!drag || drag.id !== event.pointerId) return;
      pull.current = null;
      if (!drag.active) { onTap?.(); return; }
      show(null);
      const direction = pullAnswer(event.clientX - drag.x, event.timeStamp - drag.lastTime > 80 ? 0 : drag.speed);
      if (direction) onPull(direction);
    },
    onPointerCancel: cancel,
    onLostPointerCapture: cancel,
  };
}

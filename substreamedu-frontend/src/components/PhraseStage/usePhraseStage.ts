import { RefObject, useEffect, useRef, useState } from 'react';
import { PhraseStageEngine, StageOptions, startStage } from './stage';

export const prefersReducedMotion = () =>
  typeof window.matchMedia === 'function' && Boolean(window.matchMedia('(prefers-reduced-motion: reduce)')?.matches);

type Look = Pick<StageOptions, 'pairs' | 'draggable' | 'intro' | 'world' | 'openWorld'>;

/** Runs a phrase sculpture on a page. Pass a constant `look`: a new object restarts the scene, null waits for the phrases. */
export function usePhraseStage(look: Look | null, turn: number, index = 0) {
  const page = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const place = useRef<HTMLDivElement>(null);
  const engine = useRef<PhraseStageEngine | null>(null);
  /** null: still loading; false: this browser shows plain text instead. */
  const [drawing, setDrawing] = useState<boolean | null>(null);

  useEffect(() => {
    if (!look || !page.current || !canvas.current || !place.current) return;
    const stage = startStage(
      { page: page.current, canvas: canvas.current, place: place.current },
      { ...look, reducedMotion: prefersReducedMotion(), onReady: setDrawing },
    );
    engine.current = stage;
    return () => {
      stage.dispose();
      engine.current = null;
      setDrawing(null);
    };
  }, [look]);

  useEffect(() => { engine.current?.show(index); }, [index, look]);
  useEffect(() => { engine.current?.turnTo(turn); }, [turn, look]);

  return { page, canvas, place, engine: engine as RefObject<PhraseStageEngine | null>, drawing };
}

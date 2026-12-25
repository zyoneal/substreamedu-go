import { useEffect, useRef, useState } from 'react';
import { prefersReducedMotion } from '../../PhraseStage/usePhraseStage';
import { CityEngine, startCity } from './cityEngine';
import { CityWord, planCity } from './plan';

interface CityState {
  /** null: nothing to build yet. A new list builds the city again. */
  words: readonly CityWord[] | null;
  language: string;
  selected: number | null;
  /** Found words, null without a query. */
  marked: ReadonlySet<number> | null;
  side: 0 | 1;
  onPick(id: number | null): void;
}

export function useCity({ words, language, selected, marked, side, onPick }: CityState) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const place = useRef<HTMLDivElement>(null);
  const engine = useRef<CityEngine | null>(null);
  const pick = useRef(onPick);
  pick.current = onPick;
  /** null: still loading; false: this browser shows the page without the city. */
  const [drawing, setDrawing] = useState<boolean | null>(null);

  useEffect(() => {
    if (!words?.length || !canvas.current || !place.current) return;
    const city = startCity({ canvas: canvas.current, place: place.current }, {
      buildings: planCity(words), language, reducedMotion: prefersReducedMotion(), onReady: setDrawing, onPick: id => pick.current(id),
    });
    engine.current = city;
    return () => {
      city.dispose();
      engine.current = null;
    };
  }, [words, language]);

  useEffect(() => { engine.current?.turnTo(side); }, [side, words, language]);
  useEffect(() => { engine.current?.mark(marked); }, [marked, words, language]);
  useEffect(() => { engine.current?.select(selected); }, [selected, words, language]);

  return { canvas, place, drawing };
}

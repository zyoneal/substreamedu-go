import { clamp, easeInOut, mix, smooth } from '../HomePage/scene/math';
import { Rgb, World } from '../HomePage/scene/timeline.logic';

/** How the visitor leaves a phrase: through it like a door, as it falls to dust, or by simply stepping aside. */
export type Exit = 'door' | 'dust' | 'step';
/** `away`: the picture is one plain colour, so the phrase can be replaced unseen. */
export type Phase = 'here' | 'leaving' | 'away' | 'arriving';

export interface Journey { phase: Phase; exit: Exit; seconds: number }

const LEAVE: Record<Exit, number> = { door: 0.5, dust: 0.6, step: 0.16 };
const ARRIVE: Record<Exit, number> = { door: 0.6, dust: 0.8, step: 0.4 };

/** Nothing is on screen yet: the first phrase gathers from pieces. */
export const startJourney = (): Journey => ({ phase: 'away', exit: 'dust', seconds: 0 });

export function leave(journey: Journey, exit: Exit): void {
  if (journey.phase === 'leaving' || journey.phase === 'away') return;
  Object.assign(journey, { phase: 'leaving', exit, seconds: 0 });
}

/** Moves the journey on. `ready`: the next phrase is prepared. Returns true at the moment to replace the phrase. */
export function stepJourney(journey: Journey, seconds: number, ready: boolean, instant = false): boolean {
  journey.seconds += seconds;
  if (journey.phase === 'leaving' && (instant || journey.seconds >= LEAVE[journey.exit])) Object.assign(journey, { phase: 'away', seconds: 0 });
  if (journey.phase === 'away' && ready) {
    Object.assign(journey, { phase: instant ? 'here' : 'arriving', seconds: 0 });
    return true;
  }
  if (journey.phase === 'arriving' && (instant || journey.seconds >= ARRIVE[journey.exit])) Object.assign(journey, { phase: 'here', seconds: 0 });
  return false;
}

export interface JourneyView {
  zoom: number;
  erosion: number;
  /** Share of the plain colour over everything, 0..1. */
  cover: number;
}

export function journeyView({ phase, exit, seconds }: Journey): JourneyView {
  if (phase === 'here') return { zoom: 1, erosion: 0, cover: 0 };
  if (phase === 'away') return { zoom: exit === 'door' ? 24 : 1, erosion: exit === 'dust' ? 1.6 : 0, cover: 1 };
  if (phase === 'leaving') {
    const t = clamp(seconds / LEAVE[exit]);
    if (exit === 'door') return { zoom: Math.pow(24, t * t * t), erosion: 0, cover: smooth(0.4, 1, t) };
    if (exit === 'dust') return { zoom: 1, erosion: 1.6 * t * t, cover: smooth(0.55, 1, t) };
    return { zoom: 1, erosion: 0, cover: t };
  }
  const t = easeInOut(0, 1, clamp(seconds / ARRIVE[exit]));
  return {
    zoom: exit === 'door' ? mix(0.8, 1, t) : 1,
    erosion: exit === 'dust' ? 0.9 * (1 - t) : 0,
    cover: 1 - t,
  };
}

export const plainWorld = (color: Rgb): World => [color, color, color, color];

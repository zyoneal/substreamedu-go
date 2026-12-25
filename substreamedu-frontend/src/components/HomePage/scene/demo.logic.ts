import { clamp, easeInOut, mix } from './math';

/** Seconds: morph into the phrase, time to read it, the selection sweep, time to read the meaning. */
export const MORPH = 1.5;
export const READ = 1.7;
export const SWEEP = 2.2;
export const HOLD = 3.6;
export const CYCLE = MORPH + READ + SWEEP + HOLD;

export interface DemoState {
  index: number;
  previous: number;
  /** Seconds since this phrase started. */
  time: number;
  /** 0 = English side, 1 = meaning side. */
  angle: number;
  startAngle: number;
  /** 0 = previous phrase, 1 = this phrase. */
  morph: number;
  /** How much of the phrase is highlighted, 0..1. */
  selection: number;
  /** Highlight driven by the visitor; null while the demo runs by itself. */
  manual: number | null;
  goal: number;
  holding: boolean;
  paused: boolean;
}

export const createDemo = (paused: boolean): DemoState => ({
  index: 0, previous: 0, time: MORPH, angle: 0, startAngle: 0, morph: 1,
  selection: 0, manual: null, goal: 0, holding: false, paused,
});

export function selectPhrase(demo: DemoState, index: number, instant = false): void {
  demo.startAngle = demo.angle;
  demo.previous = demo.morph < 0.5 ? demo.previous : demo.index;
  demo.index = index;
  demo.time = instant ? MORPH : 0;
  demo.manual = null;
  demo.selection = 0;
  demo.morph = instant ? 1 : 0;
  if (instant) demo.angle = 0;
}

export function grabPhrase(demo: DemoState): void {
  demo.time = Math.max(demo.time, MORPH);
  demo.manual = demo.selection;
  demo.goal = demo.selection;
  demo.holding = true;
}

export function releasePhrase(demo: DemoState, selected: boolean): void {
  demo.goal = selected ? 1 : 0;
  demo.holding = false;
}

/** Advances the demo and returns true when it moved on to another phrase. */
export function stepDemo(demo: DemoState, seconds: number, count: number, instant = false): boolean {
  if (demo.time < MORPH || (!demo.paused && demo.manual === null)) demo.time += seconds;
  const next = demo.time >= CYCLE;
  if (next) selectPhrase(demo, (demo.index + 1) % count);

  demo.morph = easeInOut(0, MORPH, demo.time);
  let selection = easeInOut(MORPH + READ, MORPH + READ + SWEEP, demo.time);
  if (demo.manual !== null) {
    demo.manual += (demo.goal - demo.manual) * (instant ? 1 : 1 - Math.exp(-seconds * 9));
    if (Math.abs(demo.goal - demo.manual) < 0.002) demo.manual = demo.goal;
    selection = demo.manual;
    if (demo.manual === demo.goal && !demo.holding) {
      demo.time = demo.goal ? MORPH + READ + SWEEP : MORPH;
      demo.manual = null;
    }
  }
  const morphing = demo.time < MORPH;
  demo.selection = morphing ? 0 : clamp(selection);
  demo.angle = morphing ? mix(demo.startAngle, 0, demo.morph) : demo.selection;
  return next;
}

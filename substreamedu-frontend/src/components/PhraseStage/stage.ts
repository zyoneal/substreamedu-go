import { cssColor, readWorld } from '../HomePage/scene/engine';
import { clamp, easeInOut, mix, smooth } from '../HomePage/scene/math';
import { createRenderer, SceneRenderer } from '../HomePage/scene/renderer';
import { loadSceneFonts } from '../HomePage/scene/sdf';
import { Frame, mixWorld, turnedCamera, World } from '../HomePage/scene/timeline.logic';
import { createSpring, stepSpring } from './spring';

export type Lines = readonly [string, string];

export interface StageElements {
  canvas: HTMLCanvasElement;
  /** The empty box of the layout that the sculpture fills. */
  place: HTMLElement;
  /** Receives --stage-room (the current room colour) and --stage-turn (0..1). */
  page: HTMLElement;
}

export interface StageOptions {
  front: Lines;
  side: Lines;
  /** Names of the --scene-* colour sets in tokens.css: the usual room and the one behind the doors. */
  world: string;
  openWorld: string;
  reducedMotion: boolean;
  onReady(ready: boolean): void;
}

export interface PhraseStageEngine {
  /** 0 shows the front phrase, 1 the side phrase. */
  turnTo(turn: number): void;
  /** A small push, for example for a key press. */
  nudge(): void;
  /** The phrase breaks into pieces and heals. */
  crumble(): void;
  /** The two lines part like doors and the camera flies between them. */
  open(): void;
  dispose(): void;
}

export const OPEN_SECONDS = 1.15;
const CRUMBLE_SECONDS = 1.1;
const INTRO_HOLD = 0.7;

/** How broken the phrase is `seconds` after a crumble. */
export const crumbleAt = (seconds: number): number =>
  0.5 * smooth(0, 0.16, seconds) * (1 - easeInOut(0.3, CRUMBLE_SECONDS, seconds));

/** Camera zoom factor and the share of the opened room's colour `seconds` after opening. */
export function openAt(seconds: number): { zoom: number; light: number } {
  const t = clamp((seconds - 0.3) / (OPEN_SECONDS - 0.3));
  return { zoom: Math.pow(70, t * t * t), light: easeInOut(0.1, 0.75, seconds) };
}

/** Through the accent colour: a straight mix of a blue and a yellow room would turn grey halfway. */
export function dawn(usual: World, opened: World, light: number): World {
  const [, front, side, top] = mixWorld(usual, opened, 0.5);
  const middle: World = [usual[3], front, side, top];
  return light < 0.5 ? mixWorld(usual, middle, light * 2) : mixWorld(middle, opened, light * 2 - 1);
}

export function startStage(elements: StageElements, options: StageOptions): PhraseStageEngine {
  const { canvas, place, page } = elements;
  const { reducedMotion } = options;
  const usual = readWorld(options.world);
  const opened = readWorld(options.openWorld);
  const turn = createSpring(reducedMotion ? 0 : 1, 34, 10.5);
  const orbit = createSpring(0, 70, 7);
  const listeners: Array<() => void> = [];
  const listen = (target: EventTarget, type: string, handler: (event: never) => void) => {
    target.addEventListener(type, handler as EventListener, { passive: true });
    listeners.push(() => target.removeEventListener(type, handler as EventListener));
  };

  let disposed = false;
  let renderer: SceneRenderer | null = null;
  let plain = false; // The page shows text instead of the sculpture.
  let width = 1;
  let height = 1;
  let slot = { x: 0, y: 0, zoom: 0.6 };
  let quality = 1;
  let goal = 0;
  let clock = 0; // Seconds since the sculpture appeared.
  let crumbled = Infinity; // Seconds since the last crumble.
  let opening = -1; // Seconds since the doors began to open, -1 while they are shut.
  let push = 1;
  let dragFrom: { x: number; orbit: number } | null = null;
  let pointer = { x: 0, y: 0 };
  let eased = { x: 0, y: 0 };
  let request = 0;
  let last = 0;
  let slowFrames = 0;
  let still = 0;
  let drawn = '';

  const resize = (full: boolean) => {
    const density = Math.min(window.devicePixelRatio || 1, 2) * (full ? 1 : quality);
    renderer?.resize(width * density, height * density);
  };

  const measure = () => {
    width = canvas.clientWidth || 1;
    height = canvas.clientHeight || 1;
    const screen = canvas.getBoundingClientRect();
    const box = place.getBoundingClientRect();
    const unit = Math.min(width, height);
    slot = {
      x: (2 * (box.left - screen.left + box.width / 2) - width) / unit,
      y: (height - 2 * (box.top - screen.top + box.height / 2)) / unit,
      zoom: Math.min(box.width / 2.6, box.height / 2.55) * 2 / unit,
    };
    drawn = '';
    resize(false);
  };

  const tick = (now: number) => {
    request = requestAnimationFrame(tick);
    const elapsed = now - last;
    last = now;
    const seconds = Math.min(50, elapsed) / 1000;

    if (renderer) clock += seconds;
    crumbled += seconds;
    if (opening >= 0) opening += seconds;
    // The visitor first meets the phrase in their own language, then it turns to English.
    turn.target = opening >= 0 ? 1 : !plain && clock < INTRO_HOLD && !reducedMotion && goal === 0 ? 1 : goal;
    stepSpring(turn, seconds, reducedMotion || !renderer);
    if (!dragFrom) stepSpring(orbit, seconds, reducedMotion);
    const follow = reducedMotion ? 1 : 1 - Math.exp(-seconds * 4);
    eased.x += (pointer.x - eased.x) * follow;
    eased.y += (pointer.y - eased.y) * follow;
    if (Math.abs(pointer.x - eased.x) + Math.abs(pointer.y - eased.y) < 0.004) eased = { ...pointer };

    const doors = openAt(reducedMotion ? 0 : Math.max(0, opening));
    const world = dawn(usual, opened, opening >= 0 && reducedMotion ? 1 : doors.light);
    page.style.setProperty('--stage-room', cssColor(world[0]));
    page.style.setProperty('--stage-turn', clamp(turn.value).toFixed(3));
    if (!renderer) return;

    const sway = reducedMotion || opening >= 0 ? 0 : 1;
    const camera = turnedCamera(turn.value);
    const turned = Math.min(1, Math.abs(orbit.value) * 1.6);
    const erosion = reducedMotion ? 0 : crumbleAt(crumbled);
    const frame: Frame = {
      ...camera, chapter: 0, progress: 0, world, angle: turn.value, zoom: slot.zoom, offset: [slot.x, slot.y],
      target: [0, 0, 0], phrases: [0, 0], morph: 0, erosion, city: 0, wall: 3.4, day: 0, review: 0,
    };
    const view = {
      angle: turn.value * Math.PI / 2 + orbit.value + eased.x * 0.06 * sway,
      elevation: Math.max(0, camera.elevation + eased.y * 0.05 * camera.between * sway, 0.3 * turned),
      distance: mix(camera.distance, Math.min(camera.distance, 6.6), turned),
      zoom: slot.zoom * mix(1, 0.8, Math.max(camera.between, turned * 0.8)) * doors.zoom,
    };

    // Moving: one fast frame. Resting: a single sharp antialiased frame, then the GPU idles.
    const key = [view.angle, view.elevation, view.distance, view.zoom, erosion, world[0], slot.x, slot.y, width, height].join();
    const resting = key === drawn;
    if (resting) {
      still += 1;
      if (still !== 4) return;
      if (quality < 1) resize(true);
    } else {
      if (still >= 4 && quality < 1) resize(false);
      still = 0;
      drawn = key;
    }
    renderer.draw(frame, view, reducedMotion ? 0 : now / 1000, resting);
    if (!resting && elapsed < 200) {
      slowFrames = elapsed > 24 ? slowFrames + 1 : Math.max(0, slowFrames - 0.5);
      if (slowFrames > 14 && quality > 0.5) {
        quality = Math.max(0.5, quality * 0.82);
        slowFrames = 0;
        resize(false);
      }
    }
  };

  const run = () => {
    const active = !document.hidden && !disposed;
    if (active && !request) {
      last = performance.now();
      request = requestAnimationFrame(tick);
    } else if (!active && request) {
      cancelAnimationFrame(request);
      request = 0;
    }
  };

  /* Turning the sculpture by hand. */
  listen(canvas, 'pointerdown', (event: PointerEvent) => {
    dragFrom = { x: event.clientX, orbit: orbit.value };
    canvas.setPointerCapture?.(event.pointerId);
  });
  listen(canvas, 'pointermove', (event: PointerEvent) => {
    if (!dragFrom) return;
    orbit.value = dragFrom.orbit - (event.clientX - dragFrom.x) / Math.min(width, 900) * 2.6;
    orbit.speed = 0;
  });
  const drop = () => { dragFrom = null; };
  listen(canvas, 'pointerup', drop);
  listen(canvas, 'pointercancel', drop);
  listen(window, 'pointermove', (event: PointerEvent) => {
    if (event.pointerType === 'mouse') pointer = { x: event.clientX / width * 2 - 1, y: event.clientY / height * 2 - 1 };
  });
  listen(document, 'visibilitychange', run);
  listen(window, 'resize', measure);
  const sizes = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
  sizes?.observe(place);
  sizes?.observe(canvas);

  const showPlain = () => {
    renderer = null;
    plain = true;
    options.onReady(false);
  };

  const build = async () => {
    try {
      const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
      if (!gl) throw new Error('WebGL 2 is unavailable');
      const sides = [options.front, options.side];
      await loadSceneFonts(sides.map(side => side.join('')).join(''));
      const built = await createRenderer(gl, sides, () => disposed);
      if (!built) return;
      if (disposed) { built.dispose(); return; }
      renderer = built;
      if (!reducedMotion && goal === 0) turn.value = 1;
      measure();
      options.onReady(true);
    } catch {
      // No WebGL 2 or a driver refused the shader: the page keeps the same phrase as plain text.
      if (!disposed) showPlain();
    }
  };
  listen(canvas, 'webglcontextlost', showPlain);

  measure();
  build();
  run();

  return {
    turnTo(next) { goal = clamp(next); },
    nudge() {
      if (reducedMotion) return;
      orbit.speed += push * 0.9;
      push = -push;
    },
    crumble() { crumbled = 0; },
    open() { if (opening < 0) opening = 0; },
    dispose() {
      disposed = true;
      run();
      listeners.forEach(remove => remove());
      sizes?.disconnect();
      renderer?.dispose();
    },
  };
}

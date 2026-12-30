import { cssColor, readWorld } from '../HomePage/scene/engine';
import { clamp, easeInOut, mix, smooth } from '../HomePage/scene/math';
import { createRenderer, SceneRenderer } from '../HomePage/scene/renderer';
import { INK_SPAN, loadSceneFonts } from '../HomePage/scene/sdf';
import { Frame, mixWorld, turnedCamera, World } from '../HomePage/scene/timeline.logic';
import type { StagePair } from './compose';
import { Exit, journeyView, leave, plainWorld, startJourney, stepJourney } from './journey';
import { createSpring, stepSpring } from './spring';

export type Lines = readonly [string, string];

export interface StageElements {
  canvas: HTMLCanvasElement;
  /** The empty box of the layout that the sculpture fills. */
  place: HTMLElement;
  /** Receives --stage-room (the current room colour) and --stage-turn (0..1). */
  page: HTMLElement;
}

/** A phrase in its own room. `pair` is null when the phrase cannot be carved: the room stays empty and the page shows text. */
export interface StageRoom { readonly key: string; readonly pair: StagePair | null; readonly world: string }

export interface StageOptions {
  /** Empty: the page brings the phrases one by one with enter(). */
  pairs: readonly StagePair[];
  /** Allow the canvas to handle dragging when the host has no swipe controls. */
  draggable?: boolean;
  /** 'side': the phrase is first met in the visitor's language. 'gather': it comes together from pieces, meaning hidden. */
  intro: 'side' | 'gather';
  /** Names of the --scene-* colour sets in tokens.css: the usual room and the one behind the doors. */
  world: string;
  openWorld: string;
  reducedMotion: boolean;
  onReady(ready: boolean): void;
}

export interface PhraseStageEngine {
  /** 0 shows the front phrase, 1 the side phrase. */
  turnTo(turn: number): void;
  /** Swaps the phrase, once the front faces the visitor again: the next meaning must not show by accident. */
  show(index: number): void;
  /** Brings the next phrase in its own room, once the current one is out of sight. */
  enter(room: StageRoom): void;
  /** Carves a phrase ahead of time, so entering its room needs no wait. */
  prepare(room: StageRoom): void;
  /** Starts the way out before the next phrase is known. */
  leave(exit: Exit): void;
  /** Turns the sculpture together with a finger; null lets it swing back. */
  lean(angle: number | null): void;
  /** A small push, for example for a key press. */
  nudge(): void;
  /** The phrase breaks into pieces and heals. */
  crumble(): void;
  /** The two lines part like doors and the camera flies between them. */
  open(): void;
  dispose(): void;
}

const BLANK: StagePair = { front: ['', ''], side: ['', ''], height: 1 };
export const OPEN_SECONDS = 1.15;
const CRUMBLE_SECONDS = 1.1;
const INTRO_HOLD = 0.7;
const GATHER_SECONDS = 1.3;
const SWAP_SECONDS = 0.6;

/** How broken the phrase is `seconds` after a crumble. */
export const crumbleAt = (seconds: number): number =>
  0.5 * smooth(0, 0.16, seconds) * (1 - easeInOut(0.3, CRUMBLE_SECONDS, seconds));

/** How far the phrase still is from being whole `seconds` after it appeared. */
export const gatherAt = (seconds: number): number => 1 - easeInOut(0, GATHER_SECONDS, seconds);

/** Show a narrow top and side edge while reading. Give the orbit its full space during a turn. */
export function readingView(rowHeight: number, pointerX: number, turning: number) {
  const facing = 1 - turning;
  return {
    depth: Math.min(0.22, rowHeight * 0.6),
    angle: (0.055 + 0.025 * clamp(pointerX, -1, 1)) * facing,
    elevation: 0.12 * facing,
    zoom: 1 + 0.14 * facing,
  };
}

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
  const meetSide = options.intro === 'side' && !reducedMotion;
  const turn = createSpring(meetSide ? 1 : 0, 34, 10.5);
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
  let slot = { x: 0, y: 0, width: 1, height: 1 };
  let shown = [0, 0]; // The phrase before the swap and the current one.
  let wanted = 0;
  let swap = 1;
  let visible = true;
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
  const rooms: boolean = !options.pairs.length;
  const journey = startJourney();
  /** Two places for phrases: one is on screen, the other gets the next phrase. */
  const slots: Array<StageRoom | null> = [null, null];
  let active = 0;
  let nextRoom: StageRoom | null = null; // The room the page asked for.
  let laterRoom: StageRoom | null = null; // The one it will probably ask for after that.
  let carving = false;
  let world = usual;
  let cover = usual[0]; // The plain colour between two rooms.
  let leaning = false;
  let top = 0; // Where the layout had the box when it was measured.
  let stale = false; // The size changed. Resizing clears the picture, so it waits for the frame that draws a new one.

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
      width: box.width * 2 / unit,
      height: box.height * 2 / unit,
    };
    top = place.offsetTop;
    drawn = '';
    stale = true;
  };

  /** Fills the free slot. The page may change its mind while a phrase is being carved. */
  const carve = async () => {
    const room = nextRoom || laterRoom;
    if (!renderer || carving || !room || slots.some(slotRoom => slotRoom?.key === room.key)) return;
    const free = 1 - active;
    carving = true;
    slots[free] = null;
    const { front, side, height: share } = room.pair || BLANK;
    try {
      await loadSceneFonts([...front, ...side].join('')).catch(() => undefined); // Another font is better than no phrase.
      for (let layer = 0; layer < 2; layer += 1) {
        await new Promise<void>(resolve => { window.setTimeout(resolve, 0); });
        if (disposed || !renderer) return;
        renderer.write(free * 2 + layer, layer ? side : front, share);
      }
      slots[free] = room;
    } finally {
      carving = false;
    }
  };

  /** Walks between the rooms and mixes their colours. */
  const travel = (seconds: number) => {
    if (journey.phase !== 'arriving') carve();
    const ready = Boolean(nextRoom && (plain || slots[1 - active]?.key === nextRoom.key));
    if (stepJourney(journey, seconds, ready, reducedMotion || plain) && nextRoom) {
      active = 1 - active;
      slots[active] = nextRoom;
      nextRoom = null;
      wanted = active;
      shown = [active, active];
      world = readWorld(slots[active]!.world);
      turn.value = goal;
      turn.speed = 0;
    }
    if (journey.phase === 'here' || journey.phase === 'arriving') {
      turn.target = goal;
      if (place.offsetTop !== top) measure(); // The controls above the box came or went: no observer reports a move.
    }
    return journeyView(journey);
  };

  const goOut = (exit: Exit) => {
    if (journey.phase === 'leaving' || journey.phase === 'away') return;
    const target = nextRoom || laterRoom;
    cover = target ? readWorld(target.world)[0] : world[0];
    leave(journey, exit);
  };

  const tick = (now: number) => {
    request = requestAnimationFrame(tick);
    const elapsed = now - last;
    last = now;
    const seconds = Math.min(50, elapsed) / 1000;

    if (renderer) clock += seconds;
    crumbled += seconds;
    if (opening >= 0) opening += seconds;
    const trip = rooms ? travel(seconds) : null;
    // The visitor first meets the phrase in their own language, then it turns to English.
    if (!trip) turn.target = opening >= 0 ? 1 : !plain && meetSide && clock < INTRO_HOLD && goal === 0 ? 1 : wanted !== shown[1] ? 0 : goal;
    stepSpring(turn, seconds, reducedMotion || !renderer);
    if (wanted !== shown[1] && swap === 1 && (reducedMotion || Math.abs(turn.value) < 0.02)) {
      shown = [shown[1], wanted];
      swap = 0;
    }
    swap = reducedMotion ? 1 : Math.min(1, swap + seconds / SWAP_SECONDS);
    if (!dragFrom && !leaning) stepSpring(orbit, seconds, reducedMotion);
    const follow = reducedMotion ? 1 : 1 - Math.exp(-seconds * 4);
    eased.x += (pointer.x - eased.x) * follow;
    eased.y += (pointer.y - eased.y) * follow;
    if (Math.abs(pointer.x - eased.x) + Math.abs(pointer.y - eased.y) < 0.004) eased = { ...pointer };

    const doors = openAt(reducedMotion ? 0 : Math.max(0, opening));
    const colors = trip ? mixWorld(world, plainWorld(cover), trip.cover) : dawn(usual, opened, opening >= 0 && reducedMotion ? 1 : doors.light);
    page.style.setProperty('--stage-room', cssColor(colors[0]));
    page.style.setProperty('--stage-turn', clamp(turn.value).toFixed(3));
    if (!renderer) return;

    const sway = reducedMotion || opening >= 0 ? 0 : 1;
    const camera = turnedCamera(turn.value);
    const turned = Math.min(1, Math.abs(orbit.value) * 1.6);
    const gather = options.intro === 'gather' && !rooms && !reducedMotion ? gatherAt(clock) : 0;
    const morph = easeInOut(0, 1, swap);
    const erosion = reducedMotion ? 0 : Math.max(crumbleAt(crumbled), gather * 0.68, trip ? trip.erosion : 0);
    const block = mix(blockAt(shown[0]), blockAt(shown[1]), morph);
    const card = slots[active]?.pair;
    const reading = card && card.height < 1
      ? readingView(block / (card.front[1] || card.side[1] ? 2 : 1), eased.x * sway, Math.max(camera.between, turned))
      : null;
    const zoom = Math.min(slot.width / 2.6, slot.height / (2 * block + 0.55));
    const frame: Frame = {
      ...camera, chapter: 0, progress: 0, world: colors, angle: turn.value, zoom, offset: [slot.x, slot.y],
      target: [0, (block - 1) * INK_SPAN, 0], phrases: [shown[0], shown[1]], morph, erosion, city: 0, wall: 3.4, day: 0, review: 0,
    };
    const view = {
      depth: reading?.depth,
      angle: turn.value * Math.PI / 2 + orbit.value + (reading?.angle ?? eased.x * 0.06 * sway),
      elevation: Math.max(0, camera.elevation + eased.y * 0.05 * camera.between * sway + (reading?.elevation ?? 0), 0.3 * turned, 0.55 * gather),
      distance: mix(camera.distance, Math.min(camera.distance, 6.6), Math.max(turned, Math.min(1, gather * 4))),
      zoom: zoom * (reading?.zoom ?? 1) * mix(1, 0.8, Math.max(camera.between, turned * 0.8, gather)) * doors.zoom * (trip ? trip.zoom : 1),
    };

    // Moving: one fast frame. Resting: a single sharp antialiased frame, then the GPU idles.
    const key = [view.angle, view.elevation, view.distance, view.zoom, view.depth, erosion, morph, shown, colors, slot.x, slot.y, width, height].join();
    const resting = key === drawn;
    if (resting) {
      still += 1;
      if (still !== 4) return;
      if (quality < 1) resize(true);
    } else {
      if (stale || (still >= 4 && quality < 1)) resize(false);
      stale = false;
      still = 0;
      drawn = key;
    }
    renderer.draw(frame, view, reducedMotion ? 0 : now / 1000, resting);
    if (!resting && elapsed < 200) {
      slowFrames = elapsed > 24 ? slowFrames + 1 : Math.max(0, slowFrames - 0.5);
      if (slowFrames > 14 && quality > 0.5) {
        quality = Math.max(0.5, quality * 0.82);
        slowFrames = 0;
        stale = true;
      }
    }
  };

  const run = () => {
    const active = visible && !document.hidden && !disposed;
    if (active && !request) {
      last = performance.now();
      request = requestAnimationFrame(tick);
    } else if (!active && request) {
      cancelAnimationFrame(request);
      request = 0;
    }
  };

  /* Turning the sculpture by hand. In rooms the page decides what a drag means and calls lean(). */
  if (options.draggable ?? !rooms) listen(canvas, 'pointerdown', (event: PointerEvent) => {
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

  const inView = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(entries => {
    visible = entries[entries.length - 1].isIntersecting;
    run();
  });
  inView?.observe(canvas);

  const blockAt = (index: number) => (rooms ? slots[index]?.pair : options.pairs[index])?.height ?? 1;

  const showPlain = () => {
    renderer = null;
    plain = true;
    options.onReady(false);
  };

  const build = async () => {
    try {
      const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
      if (!gl) throw new Error('WebGL 2 is unavailable');
      const sides = (rooms ? [BLANK, BLANK] : options.pairs).reduce<Lines[]>((all, pair) => all.concat([pair.front, pair.side]), []);
      const heights = options.pairs.reduce<number[]>((all, pair) => all.concat(pair.height, pair.height), []);
      await loadSceneFonts(sides.map(side => side.join('')).join(''));
      const built = await createRenderer(gl, sides, () => disposed, heights);
      if (!built) return;
      if (disposed) { built.dispose(); return; }
      renderer = built;
      if (meetSide && goal === 0) turn.value = 1;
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
    show(index) { wanted = index; },
    enter(room) {
      if (room.key === (nextRoom || slots[active])?.key) return;
      nextRoom = room;
      goOut('step');
    },
    prepare(room) { laterRoom = room; },
    leave: goOut,
    lean(angle) {
      leaning = angle !== null && !reducedMotion;
      if (leaning) { orbit.value = angle || 0; orbit.speed = 0; }
    },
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
      inView?.disconnect();
      renderer?.dispose();
    },
  };
}

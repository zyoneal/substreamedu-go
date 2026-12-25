import { parseColor, readWorld } from '../../HomePage/scene/engine';
import { clamp, easeInOut, mix } from '../../HomePage/scene/math';
import { createSpring, stepSpring } from '../../PhraseStage/spring';
import { distanceFor, eyeOf, Look, rayThrough, viewMatrix } from './camera';
import { CityRenderer, createCityRenderer, RAISED, SUNK } from './cityRenderer';
import { CELL, CLOSE, createLabelPainter, loadLabelFonts } from './labels';
import { Building, cityRadius, hitBuilding } from './plan';

export interface CityElements {
  canvas: HTMLCanvasElement;
  /** The empty box of the layout that the middle of the city fills. */
  place: HTMLElement;
}

export interface CityOptions {
  buildings: readonly Building[];
  /** Language of the translations on the walls. */
  language: string;
  reducedMotion: boolean;
  onReady(ready: boolean): void;
  /** A building was pressed; null: the empty ground. */
  onPick(id: number | null): void;
}

export interface CityEngine {
  /** Lights up the found words and dims the rest; null shows the whole city as usual. */
  mark(ids: ReadonlySet<number> | null): void;
  /** Flies to a word; null returns to the main square. */
  select(id: number | null): void;
  /** 0: the English walls face the visitor, 1: the translations. */
  turnTo(side: 0 | 1): void;
  dispose(): void;
}

/** The angle at which one kind of wall is easy to read and the other is still seen. */
const YAW = [0.42, 0.42 - Math.PI / 2] as const;
/** Next to one building both of its walls can be read. */
const CLOSE_YAW = [0.62, 0.62 - Math.PI / 2] as const;
const TILT = 0.5;
const TALL_TILT = 0.68; // In a narrow window more of the ground fills the height.
const CLOSE_TILT = 0.34;
const BLEND_SECONDS = 0.35;
/** Texts painted per frame: more would be felt as a stutter. */
const PAINT_AT_ONCE = 40;
const RISE_SECONDS = 2.4;

export function startCity({ canvas, place }: CityElements, options: CityOptions): CityEngine {
  const { buildings, reducedMotion } = options;
  const index = new Map(buildings.map(({ word }, i) => [word.id, i]));
  const home = cityRadius(buildings);
  const tallest = buildings.reduce((top, { height }) => Math.max(top, height), 0);
  const spring = (value: number) => createSpring(value, 26, 10);
  const yaw = spring(YAW[0] + (reducedMotion ? 0 : 0.7));
  const tilt = spring(TILT);
  const focus = [spring(0), spring(0), spring(0)];
  const radius = spring(home * (reducedMotion ? 1 : 1.25));
  const springs = [yaw, tilt, radius, ...focus];
  const painter = createLabelPainter(options.language);
  const listeners: Array<() => void> = [];
  const listen = (target: EventTarget, type: string, handler: (event: never) => void) => {
    target.addEventListener(type, handler as EventListener, { passive: true });
    listeners.push(() => target.removeEventListener(type, handler as EventListener));
  };

  let renderer: CityRenderer | null = null;
  let disposed = false;
  let visible = true;
  let width = 1;
  let height = 1;
  let shift: [number, number] = [0, 0];
  let share: [number, number] = [1, 1]; // Half of the box, as a share of half the canvas height.
  let quality = 1;
  let slow = 0;
  let clock = 0;
  let blend = 1;
  let dirty = true;
  let sharp = false; // The resting frame is on the screen.
  let request = 0;
  let last = 0;
  let side: 0 | 1 = 0;
  let selected = -1;
  let hovered = -1;
  let marked: ReadonlySet<number> | null = null;
  let drag: { x: number; y: number; yaw: number; tilt: number; moved: boolean } | null = null;
  const slots = new Map<number, number>(); // Building to its place in the atlas.
  let free: number[] = [];
  let queue: number[] = [];

  const measure = () => {
    width = canvas.clientWidth || 1;
    height = canvas.clientHeight || 1;
    const screen = canvas.getBoundingClientRect();
    const box = place.getBoundingClientRect();
    shift = [
      (box.left - screen.left + box.width / 2) / width * 2 - 1,
      1 - (box.top - screen.top + box.height / 2) / height * 2,
    ];
    share = [box.width / height, box.height / height];
    dirty = true;
  };

  const lookNow = (): Look => {
    const size = radius.value;
    // The city is wide and, seen from above, rather flat: fit the width first, then what stands up.
    const across = distanceFor(size, share[0]);
    const lift = Math.sin(tilt.value) * size + Math.cos(tilt.value) * Math.min(tallest, size) * 0.5;
    const along = distanceFor(lift, share[1]);
    return {
      yaw: yaw.value, tilt: tilt.value, distance: Math.max(across, along) * 1.1,
      focus: [focus[0].value, focus[1].value, focus[2].value], shift, aspect: width / height,
    };
  };

  const usualState = (i: number) => {
    if (i === selected) return 2;
    if (marked) return !marked.has(buildings[i].word.id) ? 0 : selected < 0 ? 1 : 0.55;
    return selected < 0 ? 1 : 0;
  };
  const stateOf = (i: number) => (i === hovered && i !== selected ? usualState(i) + 0.45 : usualState(i));
  const heightAt = (i: number) => mix(Math.min(SUNK, buildings[i].height), buildings[i].height, clamp(stateOf(i)));
  const narrow = () => share[0] < share[1];
  const repaint = () => {
    renderer?.states(stateOf, blend);
    blend = reducedMotion ? 1 : 0;
    dirty = true;
  };

  /** The atlas holds only a part of a big dictionary: the words nearest to the camera get their texts. */
  const relabel = () => {
    if (!renderer) return;
    const [x, z] = [focus[0].target, focus[2].target];
    const near = buildings.map((building, i) => ({ i, far: Math.hypot(building.x - x, building.z - z) }))
      .sort((a, b) => a.far - b.far).slice(0, renderer.labels).map(({ i }) => i);
    const wanted = new Set(near);
    Array.from(slots.keys()).forEach(i => {
      if (wanted.has(i)) return;
      free.push(slots.get(i)!);
      slots.delete(i);
      renderer!.label(i, -1);
    });
    queue = near.filter(i => !slots.has(i));
  };

  const paintLabels = () => {
    if (!renderer || !queue.length) return;
    queue.splice(0, PAINT_AT_ONCE).forEach(i => {
      const slot = free.pop();
      if (slot === undefined) return;
      slots.set(i, slot);
      const { word } = buildings[i];
      const front = renderer!.write(slot, 0, painter.front(word, CELL));
      const back = renderer!.write(slot, 1, painter.side(word, CELL));
      renderer!.label(i, slot, front, back);
    });
    renderer.labelsReady();
    dirty = true;
  };

  const aim = () => {
    const building = buildings[selected];
    const tall = building ? Math.max(RAISED, building.height) : 0;
    radius.target = building ? Math.max(3.1, tall * 0.62) : home * (narrow() ? 0.82 : 1);
    tilt.target = building ? CLOSE_TILT : narrow() ? TALL_TILT : TILT;
    [building?.x ?? 0, building ? tall * 0.5 : Math.min(tallest, home) * 0.22, building?.z ?? 0]
      .forEach((value, i) => { focus[i].target = value; });
    // Keep the turn made by hand, but bring the asked wall back to the visitor.
    const facing = (building ? CLOSE_YAW : YAW)[side];
    yaw.target = facing + Math.round((yaw.value - facing) / (Math.PI * 2)) * Math.PI * 2;
    relabel();
    renderer?.choose(selected, which => (which ? painter.side(building.word, CLOSE) : painter.front(building.word, CLOSE)));
    dirty = true;
  };

  const tick = (now: number) => {
    request = requestAnimationFrame(tick);
    const elapsed = now - last;
    last = now;
    const seconds = Math.min(50, elapsed) / 1000;
    if (!renderer) return;
    paintLabels();
    const moving = springs.some(item => item.value !== item.target || item.speed !== 0);
    const rising = clock < RISE_SECONDS;
    const resting = !moving && !rising && blend >= 1 && !dirty;
    // Moving: fast frames. Resting: a single sharp one, then the GPU idles.
    if (resting && (sharp || queue.length)) return;
    sharp = resting;
    dirty = false;
    clock += seconds;
    blend = Math.min(1, blend + seconds / BLEND_SECONDS);
    if (!drag?.moved) springs.forEach(item => stepSpring(item, seconds, reducedMotion));
    const density = Math.min(window.devicePixelRatio || 1, 2) * (resting ? 1 : quality);
    renderer.resize(width * density, height * density);
    const look = lookNow();
    renderer.draw({
      view: viewMatrix(look), seconds: reducedMotion ? 99 : clock, blend: easeInOut(0, 1, blend),
      fog: [look.focus[0], look.focus[2], radius.value * 1.25 + 1, radius.value * 2.6 + 5],
    });
    if (!resting && elapsed < 200) slow = elapsed > 24 ? slow + 1 : Math.max(0, slow - 0.5);
    if (slow > 14 && quality > 0.5) {
      quality = Math.max(0.5, quality * 0.8);
      slow = 0;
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

  const buildingAt = (event: PointerEvent) => {
    const box = canvas.getBoundingClientRect();
    const look = lookNow();
    const x = (event.clientX - box.left) / box.width * 2 - 1;
    const y = 1 - (event.clientY - box.top) / box.height * 2;
    return hitBuilding(buildings, eyeOf(look), rayThrough(look, x, y), heightAt);
  };
  const hover = (next: number) => {
    if (next === hovered) return;
    hovered = next;
    canvas.style.cursor = next >= 0 ? 'pointer' : '';
    repaint();
  };

  listen(canvas, 'pointerdown', (event: PointerEvent) => {
    if (event.button !== 0) return;
    drag = { x: event.clientX, y: event.clientY, yaw: yaw.value, tilt: tilt.value, moved: false };
    canvas.setPointerCapture?.(event.pointerId);
  });
  listen(canvas, 'pointermove', (event: PointerEvent) => {
    if (!renderer) return;
    if (!drag) {
      if (event.pointerType === 'mouse') hover(buildingAt(event));
      return;
    }
    const [x, y] = [event.clientX - drag.x, event.clientY - drag.y];
    if (!drag.moved && Math.hypot(x, y) < 6) return;
    if (!drag.moved) hover(-1);
    drag.moved = true;
    yaw.value = drag.yaw - x * 0.0075;
    yaw.target = yaw.value;
    yaw.speed = 0;
    if (event.pointerType === 'mouse') {
      tilt.value = clamp(drag.tilt + y * 0.004, 0.16, 1.2);
      tilt.target = tilt.value;
      tilt.speed = 0;
    }
    dirty = true;
  });
  listen(canvas, 'pointerup', (event: PointerEvent) => {
    const pressed = drag && !drag.moved;
    drag = null;
    if (!pressed || !renderer) return;
    const hit = buildingAt(event);
    options.onPick(hit < 0 ? null : buildings[hit].word.id);
  });
  listen(canvas, 'pointercancel', () => { drag = null; });
  listen(canvas, 'pointerleave', () => { if (!drag) hover(-1); });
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

  const fail = () => {
    renderer = null;
    options.onReady(false);
  };
  const build = async () => {
    try {
      const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
      if (!gl) throw new Error('WebGL 2 is unavailable');
      await loadLabelFonts(buildings.map(({ word }) => word));
      if (disposed) return;
      const ink = parseColor(getComputedStyle(document.documentElement).getPropertyValue('--scene-city-room'));
      renderer = createCityRenderer(gl, buildings, readWorld('city'), readWorld('open')[0], ink);
      free = Array.from({ length: renderer.labels }, (_, i) => renderer!.labels - 1 - i);
      measure();
      repaint();
      aim();
      focus.forEach(item => { if (selected < 0) item.value = item.target; });
      options.onReady(true);
    } catch {
      // No WebGL 2 or a driver refused the shader: the page works without the picture.
      if (!disposed) fail();
    }
  };
  listen(canvas, 'webglcontextlost', fail);
  measure();
  build();
  run();

  return {
    mark(ids) { marked = ids; repaint(); },
    select(id) {
      const next = id === null ? -1 : index.get(id) ?? -1;
      if (next === selected) return;
      selected = next;
      hovered = -1;
      repaint();
      aim();
    },
    turnTo(next) {
      if (next === side) return;
      side = next;
      aim();
    },
    dispose() {
      disposed = true;
      run();
      listeners.forEach(remove => remove());
      sizes?.disconnect();
      inView?.disconnect();
      renderer?.dispose();
      renderer = null;
    },
  };
}

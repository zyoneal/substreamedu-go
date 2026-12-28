import { createDemo, CYCLE, grabPhrase, MORPH, READ, releasePhrase, selectPhrase, stepDemo, SWEEP } from './demo.logic';
import { clamp, mix, smooth } from './math';
import { MEANINGS, PHRASES, PhraseMeaning } from './phrases';
import { createRenderer, SceneRenderer } from './renderer';
import { loadSceneFonts } from './sdf';
import { createSound, SceneSound } from './sound';
import { Box, Chapter, chapterAt, ChapterKind, chapterOpacity, followScroll, Frame, frameAt, memorySlot, Rgb, Slot, World, WorldName } from './timeline.logic';

export interface SceneElements {
  root: HTMLElement;
  canvas: HTMLCanvasElement;
  stage: HTMLElement;
  phrase: HTMLElement;
  day: HTMLElement;
  /** Receives --home-room and --home-ink, so the page header can follow the scene. */
  page: HTMLElement;
}

export interface SceneOptions {
  meanings: readonly PhraseMeaning[];
  reducedMotion: boolean;
  formatDay(day: number): string;
  onPhrase(index: number): void;
  onReveal(revealed: boolean): void;
  onReady(ready: boolean): void;
}

export interface SceneEngine {
  select(index: number): void;
  setPaused(paused: boolean): void;
  setSound(on: boolean): void;
  dispose(): void;
}

const WORLD_NAMES: readonly WorldName[] = ['film', 'video', 'book', 'song', 'memory', 'city'];
const ORDER = PHRASES.map(phrase => phrase.id);
const PARTS = ['room', 'front', 'side', 'top'] as const;
const BLACK: Rgb = [0, 0, 0];
const HEADER = 56;

export function parseColor(value: string): Rgb {
  const match = /^#([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(value.trim());
  if (!match) return BLACK;
  const channel = (hex: string) => Math.pow(parseInt(hex, 16) / 255, 2.2);
  return [channel(match[1]), channel(match[2]), channel(match[3])];
}

export const cssColor = (color: Rgb) =>
  `rgb(${color.map(v => Math.round(clamp(Math.pow(v, 1 / 2.2)) * 255)).join(' ')})`;

/** Room colours come from src/styles/tokens.css (--scene-*). */
export function readWorld(name: string): World {
  const style = getComputedStyle(document.documentElement);
  const [room, front, side, top] = PARTS.map(part => parseColor(style.getPropertyValue(`--scene-${name}-${part}`)));
  return [room, front, side, top];
}

function readWorlds(): Record<WorldName, World> {
  const worlds = {} as Record<WorldName, World>;
  WORLD_NAMES.forEach(name => { worlds[name] = readWorld(name); });
  return worlds;
}

export function startScene(elements: SceneElements, options: SceneOptions): SceneEngine {
  const { root, canvas, stage, phrase, day, page } = elements;
  const { reducedMotion } = options;
  const worlds = readWorlds();
  const demo = createDemo(reducedMotion);
  let compact = reducedMotion;
  let revealed = false;
  root.toggleAttribute('data-compact', compact);
  const pins = Array.from(root.querySelectorAll<HTMLElement>('[data-chapter]'));
  const tabs = Array.from(root.querySelectorAll<HTMLElement>('[data-tab]'));
  const listeners: Array<() => void> = [];
  const listen = (target: EventTarget, type: string, handler: (event: never) => void) => {
    target.addEventListener(type, handler as EventListener, { passive: type !== 'pointerdown' });
    listeners.push(() => target.removeEventListener(type, handler as EventListener));
  };

  let disposed = false;
  let renderer: SceneRenderer | null = null;
  let firstFrame = true;
  let sound: SceneSound | null = null;
  let chapters: Chapter[] = [];
  let slot: Slot = { x: 0, y: 0, zoom: 0.6 };
  let rest: Slot = slot;
  let width = 1;
  let height = 1;
  let origin = 0;
  let headerEnd = 0;
  let quality = 1;
  let scroll = 0; // Where the page is.
  let shown = 0; // Where the camera is: it glides after the page.
  let intro = reducedMotion ? 1 : 0;
  let orbit = 0;
  let dragFrom: { x: number; orbit: number } | null = null;
  let pointer = { x: 0, y: 0 };
  let eased = { x: 0, y: 0 };
  let request = 0;
  let visible = true;
  let last = 0;
  let slowFrames = 0;
  let still = 0;
  let drawn = '';
  let stale = false; // The size changed. Resizing clears the picture, so it waits for the frame that draws a new one.
  let room = '';

  const resize = (full: boolean) => {
    const density = Math.min(window.devicePixelRatio || 1, 2) * (full ? 1 : quality);
    renderer?.resize(width * density, height * density);
  };

  const memory = pins.filter(pin => pin.dataset.chapter === 'memory')[0];
  day.textContent = options.formatDay(1); // Captions are measured before the chapter is first shown.
  const boxOf = (element: HTMLElement): Box => ({
    left: element.offsetLeft, top: element.offsetTop,
    right: element.offsetLeft + element.offsetWidth, bottom: element.offsetTop + element.offsetHeight,
  });

  const measure = () => {
    width = canvas.clientWidth || 1;
    height = canvas.clientHeight || 1;
    origin = root.getBoundingClientRect().top + window.scrollY;
    headerEnd = (compact ? pins[0] : root).offsetHeight - HEADER;
    chapters = pins.map(pin => {
      const box = pin.parentElement || pin;
      return { kind: pin.dataset.chapter as ChapterKind, top: box.offsetTop, height: Math.max(1, box.offsetHeight - height) };
    });
    const screen = pins[0].getBoundingClientRect();
    const place = stage.getBoundingClientRect();
    const unit = Math.min(width, height);
    slot = {
      x: (2 * (place.left - screen.left + place.width / 2) - width) / unit,
      y: (height - 2 * (place.top - screen.top + place.height / 2)) / unit,
      zoom: Math.min(place.width / 2.6, place.height / 2.55) * 2 / unit,
    };
    const [text, days] = [memory.querySelector('h2')?.parentElement || memory, day.parentElement || day].map(boxOf);
    rest = memorySlot({ width, height }, text, days);
    drawn = '';
    stale = true;
  };

  const paintRoom = (frame: Frame) => {
    const next = cssColor(frame.world[0]);
    if (next === room) return;
    room = next;
    const [r, g, b] = frame.world[0];
    // Switch near the equal-contrast point of the two inks, including mid-transition.
    const light = r * 0.2126 + g * 0.7152 + b * 0.0722 > 0.19;
    page.style.setProperty('--home-room', next);
    page.dataset.homeTone = light ? 'light' : 'dark';
  };

  const paintHeader = (busy: boolean) => {
    // The lesson anchor aligns with the header. Fractional viewport heights can round either way.
    const next = scroll >= headerEnd - 1 ? 'past' : busy ? 'busy' : 'clear';
    if (page.dataset.homeScene !== next) page.dataset.homeScene = next;
  };

  const paintPage = (frame: Frame) => {
    const chapter = compact ? 0 : chapterAt(scroll, chapters);
    paintRoom(frame);
    paintHeader(compact ? scroll > 0 : frame.city > 0.3);
    if (!compact) pins.forEach((pin, i) => {
      const { kind, top, height: size } = chapters[i];
      const opacity = i !== chapter ? 0 : size > 1 ? chapterOpacity(kind, (scroll - top) / size) : 1;
      pin.style.opacity = opacity.toFixed(3);
      pin.style.visibility = opacity > 0.01 ? 'visible' : 'hidden';
    });
    if (chapter === 0) {
      const selecting = !demo.paused && demo.manual === null && demo.time > MORPH + 0.5 && demo.time < MORPH + READ + SWEEP + 0.5;
      const first = pins[0].style;
      first.setProperty('--selected', demo.selection.toFixed(4));
      first.setProperty('--cursor', selecting ? '1' : '0');
      const opacity = smooth(0.75, 1, demo.selection);
      first.setProperty('--meaning', opacity.toFixed(3));
      if (revealed !== (opacity > 0.5)) {
        revealed = opacity > 0.5;
        options.onReveal(revealed);
      }
      tabs.forEach((tab, i) => {
        const progress = i !== demo.index ? 0 : demo.paused ? 1 : clamp(demo.time / CYCLE);
        tab.style.setProperty('--progress', progress.toFixed(3));
      });
    }
    if (frame.day) {
      const label = options.formatDay(frame.day);
      if (day.textContent !== label) day.textContent = label;
      pins[frame.chapter].style.setProperty('--review', frame.review.toFixed(3));
    }
  };

  const tick = (now: number) => {
    request = requestAnimationFrame(tick);
    const elapsed = now - last;
    last = now;
    const seconds = Math.min(50, elapsed) / 1000;
    const ease = (speed: number) => (reducedMotion ? 1 : 1 - Math.exp(-seconds * speed));

    scroll = window.scrollY - origin;
    shown = followScroll(shown, scroll, ease(12), height * 0.2);
    if (renderer) intro = Math.min(1, intro + seconds / 1.8);
    // Away from the first screen the demo waits, but never halfway between two phrases.
    const watching = scroll < height * 0.15 || demo.time < MORPH;
    const advancing = demo.manual !== null || (watching && (intro >= 0.7 || !renderer));
    if (advancing && stepDemo(demo, seconds, PHRASES.length, reducedMotion)) {
      options.onPhrase(demo.index);
    }
    eased.x += (pointer.x - eased.x) * ease(4);
    eased.y += (pointer.y - eased.y) * ease(4);
    if (Math.abs(pointer.x - eased.x) + Math.abs(pointer.y - eased.y) < 0.004) eased = { ...pointer };
    if (!dragFrom) orbit *= reducedMotion ? 0 : Math.exp(-seconds * 2.6);
    if (Math.abs(orbit) < 0.0005) orbit = 0;

    const frame = frameAt(compact ? 0 : shown, chapters, { width, height }, slot, rest, demo, worlds, ORDER);
    paintPage(frame);
    sound?.follow(frame);
    if (!renderer) return;

    const camera = {
      angle: frame.angle * Math.PI / 2 + orbit + (reducedMotion ? 0 : eased.x * 0.06),
      elevation: Math.max(0, frame.elevation + (reducedMotion ? 0 : eased.y * 0.05 * frame.between)),
      distance: frame.distance,
      zoom: frame.zoom,
    };
    if (intro < 1) {
      const e = 1 - Math.pow(1 - intro, 4);
      camera.angle += (1 - e) * 1.15;
      camera.elevation += (1 - e) * 0.55;
      camera.distance = mix(5.4, camera.distance, e);
      camera.zoom *= mix(1.5, 1, e);
    }
    if (orbit) {
      const amount = Math.min(1, Math.abs(orbit) * 1.6);
      camera.elevation = Math.max(camera.elevation, 0.3 * amount);
      camera.distance = mix(camera.distance, 6.6, amount);
      camera.zoom *= 1 - 0.16 * amount;
    }

    // Moving: one fast frame. Resting: a single sharp antialiased frame, then the GPU idles.
    const key = [camera.angle, camera.elevation, camera.distance, camera.zoom, frame.offset, frame.morph, frame.erosion,
      frame.city, frame.phrases, frame.target, room, width, height].join();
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
    renderer.draw(frame, camera, reducedMotion ? 0 : now / 1000, resting);
    if (firstFrame) {
      firstFrame = false;
      options.onReady(true);
    }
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
    sound?.setAudible(active);
    if (active && !request) {
      last = performance.now();
      request = requestAnimationFrame(tick);
    } else if (!active && request) {
      cancelAnimationFrame(request);
      request = 0;
    }
  };

  /* Selecting the phrase with a pointer or the keyboard. */
  let press: { at: number; x: number; selected: boolean } | null = null;
  const along = (event: PointerEvent) => {
    const box = phrase.getBoundingClientRect();
    return clamp((event.clientX - box.left) / (box.width || 1));
  };
  const finish = (selected: boolean) => {
    // A manually opened translation stays put until the reader closes it or picks another format.
    demo.paused = reducedMotion || selected;
    releasePhrase(demo, selected);
    if (selected) sound?.chime();
  };
  const cancel = () => { // The browser took the gesture over to scroll the page.
    if (press) releasePhrase(demo, press.selected);
    press = null;
  };
  const release = (event: PointerEvent) => {
    if (!press) return;
    const tapped = Math.abs(event.clientX - press.x) < 6;
    finish(tapped ? !press.selected : demo.goal > 0.45);
    press = null;
  };
  listen(phrase, 'pointerdown', (event: PointerEvent) => {
    event.preventDefault();
    phrase.setPointerCapture?.(event.pointerId);
    grabPhrase(demo);
    press = { at: along(event), x: event.clientX, selected: demo.selection > 0.5 };
  });
  listen(phrase, 'pointermove', (event: PointerEvent) => {
    if (press && Math.abs(event.clientX - press.x) > 4) demo.goal = clamp(Math.abs(along(event) - press.at) / 0.8);
  });
  listen(phrase, 'pointerup', release);
  listen(phrase, 'pointercancel', cancel);
  listen(phrase, 'click', (event: MouseEvent) => {
    if (event.detail !== 0) return; // Pointer presses are handled above; this is Enter, Space or a screen reader.
    const selected = demo.selection > 0.5;
    grabPhrase(demo);
    finish(!selected);
  });

  /* Turning the sculpture by hand. */
  listen(canvas, 'pointerdown', (event: PointerEvent) => {
    dragFrom = { x: event.clientX, orbit };
    canvas.setPointerCapture?.(event.pointerId);
  });
  listen(canvas, 'pointermove', (event: PointerEvent) => {
    if (dragFrom) orbit = dragFrom.orbit - (event.clientX - dragFrom.x) / Math.min(width, 900) * 2.6;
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
  sizes?.observe(stage);
  const inView = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(entries => {
    visible = entries[entries.length - 1].isIntersecting;
    scroll = window.scrollY - origin;
    if (!visible) paintHeader(false); // A fast flick can leave the scene before its next frame.
    run();
  });
  inView?.observe(root);

  const fallbackToText = () => {
    if (disposed) return;
    renderer = null;
    compact = true;
    root.toggleAttribute('data-compact', true);
    // Context loss can occur after the scroll sequence has hidden one of the captions.
    pins.forEach(pin => {
      pin.style.removeProperty('opacity');
      pin.style.removeProperty('visibility');
    });
    measure();
    options.onReady(false);
  };
  const build = async () => {
    try {
      const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
      if (!gl) throw new Error('WebGL 2 is unavailable');
      const sides: Array<readonly [string, string]> = [];
      PHRASES.forEach((item, i) => sides.push(item.lines, (options.meanings[i] || MEANINGS.en[i]).lines));
      await loadSceneFonts(sides.map(side => side.join('')).join(''));
      const built = await createRenderer(gl, sides, () => disposed);
      if (!built) return;
      if (disposed) { built.dispose(); return; }
      renderer = built;
      measure();
    } catch {
      // No WebGL 2 or a driver refused the shader: the page keeps the same phrases as plain text.
      fallbackToText();
    }
  };
  listen(canvas, 'webglcontextlost', fallbackToText);

  measure();
  scroll = window.scrollY - origin;
  shown = scroll;
  build();
  run();

  return {
    select(index) {
      demo.paused = reducedMotion;
      selectPhrase(demo, index, reducedMotion);
      options.onPhrase(index);
    },
    setPaused(paused) { demo.paused = paused; },
    setSound(on) {
      if (on && !sound) sound = createSound();
      sound?.setOn(on);
    },
    dispose() {
      disposed = true;
      run();
      listeners.forEach(remove => remove());
      sizes?.disconnect();
      inView?.disconnect();
      renderer?.dispose();
      sound?.dispose();
      delete page.dataset.homeScene;
      delete page.dataset.homeTone;
      page.style.removeProperty('--home-room');
    },
  };
}

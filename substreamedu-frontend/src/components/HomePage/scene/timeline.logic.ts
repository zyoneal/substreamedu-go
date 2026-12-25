import type { DemoState } from './demo.logic';
import { clamp, easeInOut, mix, smooth } from './math';

export type Rgb = readonly [number, number, number];
/** Room, English face, meaning face, top face (linear RGB). */
export type World = readonly [Rgb, Rgb, Rgb, Rgb];
export type WorldName = 'film' | 'video' | 'book' | 'song' | 'memory' | 'city';
export type Point = readonly [number, number];
export type ChapterKind = 'hero' | 'memory' | 'city';

/** `height` is the scroll distance during which the chapter stays on screen. */
export interface Chapter { kind: ChapterKind; top: number; height: number }
export interface View { width: number; height: number }
/** Where the first screen leaves room for the sculpture, in shader units. */
export interface Slot { x: number; y: number; zoom: number }

export interface Frame {
  chapter: number;
  progress: number;
  world: World;
  /** 0 = English side, 1 = meaning side. */
  angle: number;
  /** 0 when one language faces the visitor, 1 halfway between them. */
  between: number;
  elevation: number;
  distance: number;
  zoom: number;
  offset: Point;
  target: readonly [number, number, number];
  phrases: Point;
  morph: number;
  erosion: number;
  city: number;
  wall: number;
  day: number;
  review: number;
}

/** Illustrative FSRS schedule: each review adds a longer gap. */
const REVIEW_DAYS = [1, 2, 5, 14];
const REVIEW_GAPS = [1, 3, 9, 24];
const EROSION = [0.68, 0.55, 0.4, 0.2];
const LAST_DAY = REVIEW_DAYS[3] + REVIEW_GAPS[3];

const mixPoint = (a: Point, b: Point, t: number): Point => [mix(a[0], b[0], t), mix(a[1], b[1], t)];
const mixRgb = (a: Rgb, b: Rgb, t: number): Rgb => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
export const mixWorld = (a: World, b: World, t: number): World =>
  [mixRgb(a[0], b[0], t), mixRgb(a[1], b[1], t), mixRgb(a[2], b[2], t), mixRgb(a[3], b[3], t)];

export function memoryAt(progress: number): { day: number; erosion: number; review: number } {
  const cycles = clamp((progress - 0.16) / 0.74) * 4;
  if (cycles >= 4) return { day: LAST_DAY, erosion: 0, review: 0 };
  const n = Math.floor(cycles);
  const local = cycles - n;
  const faded = clamp(local / 0.82);
  return {
    day: Math.round(REVIEW_DAYS[n] + REVIEW_GAPS[n] * faded),
    erosion: progress < 0.16 ? 0 : EROSION[n] * Math.pow(clamp(local / 0.8), 1.25) * (1 - smooth(0.84, 0.97, local)),
    review: smooth(0.8, 0.86, local),
  };
}

export function frameAt(
  scroll: number, chapters: readonly Chapter[], view: View, slot: Slot,
  demo: DemoState, worlds: Readonly<Record<WorldName, World>>, order: readonly WorldName[],
): Frame {
  const chapter = chapterAt(scroll, chapters);
  const { kind, top, height } = chapters[chapter];
  const p = clamp((scroll - top) / height);

  const narrow = view.width < 760;
  const zoom = narrow ? 0.7 : 0.62;
  const beside: Point = narrow ? [0, 0.34] : [Math.min(0.62, (view.width / view.height - 1) * 0.62), 0];
  const hero = {
    angle: demo.angle, offset: [slot.x, slot.y] as Point,
    world: mixWorld(worlds[order[demo.previous]], worlds[order[demo.index]], demo.morph),
  };
  const frame: Frame = {
    chapter, progress: p, world: hero.world, angle: hero.angle, between: 0, elevation: 0, distance: 0,
    zoom: slot.zoom, offset: hero.offset, target: [0, 0, 0], phrases: [demo.previous, demo.index], morph: demo.morph,
    erosion: 0, city: 0, wall: 3.4, day: 0, review: 0,
  };
  let cityElevation = 0;

  if (kind === 'memory') {
    const t = easeInOut(0, 0.13, p);
    const cycles = clamp((p - 0.16) / 0.74) * 4;
    Object.assign(frame, memoryAt(p), {
      phrases: [demo.index, 0], morph: t, world: mixWorld(hero.world, worlds.memory, t),
      angle: mix(hero.angle, 0.2, t) + cycles * 0.04 * t,
      zoom: mix(slot.zoom, zoom, t), offset: mixPoint(hero.offset, beside, t),
    });
  } else if (kind === 'city') {
    const t = easeInOut(0, 0.7, p);
    cityElevation = mix(0, 0.62, t);
    Object.assign(frame, {
      phrases: [0, 0], morph: 0, world: mixWorld(worlds.memory, worlds.city, smooth(0, 0.14, p)),
      angle: mix(0.36, 0.5, easeInOut(0, 0.4, p)) + p * 0.25,
      city: clamp(p * 1.35), wall: 3.4 + Math.pow(p * 6, 3) * 4,
      zoom: mix(zoom, narrow ? 0.17 : 0.2, t), offset: mixPoint(beside, [0, narrow ? 0.1 : 0], t),
      target: [-p * 3, -0.5 * t, -p * 3],
    });
  }

  // Between the two sides the camera comes closer and rises, so the volume and both wall shadows show.
  const between = Math.sin(clamp(frame.angle) * Math.PI);
  frame.between = between;
  frame.elevation = 0.42 * between;
  frame.distance = 60 * Math.pow(6.2 / 60, Math.pow(between, 0.45));
  const step = mix(1, narrow ? 0.74 : 0.8, between);
  if (kind === 'city') {
    frame.zoom *= mix(step, 1, smooth(0, 0.5, p));
    frame.elevation = mix(frame.elevation, cityElevation, smooth(0, 0.5, p));
    frame.distance = mix(frame.distance, 15, smooth(0, 0.6, p));
  } else {
    frame.zoom *= step;
  }
  return frame;
}

/** Text of a chapter is only visible while the chapter is pinned, so it never slides under the header. */
export function chapterOpacity(kind: ChapterKind, progress: number): number {
  if (kind === 'hero') return 1 - smooth(0.2, 0.9, progress);
  if (kind === 'city') return smooth(0.2, 0.42, progress);
  return smooth(0.08, 0.17, progress) * (1 - smooth(0.92, 0.99, progress));
}

export function chapterAt(scroll: number, chapters: readonly Chapter[]): number {
  const index = chapters.findIndex(item => scroll < item.top + item.height);
  return index < 0 ? chapters.length - 1 : index;
}

/** The camera glides after the page, but never falls further behind than `reach` pixels. */
export const followScroll = (current: number, target: number, ease: number, reach: number): number => {
  const next = Math.min(target + reach, Math.max(target - reach, current + (target - current) * ease));
  return Math.abs(target - next) < 0.3 ? target : next;
};

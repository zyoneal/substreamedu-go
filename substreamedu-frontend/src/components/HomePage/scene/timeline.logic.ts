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
/** Where the page leaves room for the sculpture, in shader units. */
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

/** Illustrative FSRS schedule: the phrase fades by the day of the review and then holds much longer. */
const REVIEW_DAY = 5;
const LAST_DAY = 38;

const mixPoint = (a: Point, b: Point, t: number): Point => [mix(a[0], b[0], t), mix(a[1], b[1], t)];
const mixRgb = (a: Rgb, b: Rgb, t: number): Rgb => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
export const mixWorld = (a: World, b: World, t: number): World =>
  [mixRgb(a[0], b[0], t), mixRgb(a[1], b[1], t), mixRgb(a[2], b[2], t), mixRgb(a[3], b[3], t)];

/** One story without repeats: the phrase crumbles once, a review puts it back together, and it stays whole. */
export function memoryAt(progress: number): { day: number; erosion: number; review: number } {
  const fading = clamp((progress - 0.18) / 0.34);
  const holding = easeInOut(0.7, 0.92, progress);
  return {
    day: Math.round(mix(mix(1, REVIEW_DAY, fading), LAST_DAY, holding)),
    erosion: 0.68 * Math.pow(fading, 1.25) * (1 - easeInOut(0.56, 0.72, progress)),
    review: smooth(0.5, 0.54, progress) * (1 - smooth(0.7, 0.74, progress)),
  };
}

export interface Box { left: number; top: number; right: number; bottom: number }

/** Half of the sculpture, turned to its corner, at zoom 1 and relative to the shorter side of the screen. */
const HALF = { width: 0.56, height: 0.62 };
export const isNarrow = (view: View): boolean => view.width < 760;

/** Puts the memory sculpture between its two captions: below the day on a phone, to the left of it on a wide screen. */
export function memorySlot(view: View, text: Box, day: Box): Slot {
  const unit = Math.min(view.width, view.height);
  const narrow = isNarrow(view);
  const zoom = narrow ? 0.7 : 0.62;
  const free = narrow ? text.top - day.bottom : day.left - text.right;
  if (free <= 0) return { x: 0, y: 0, zoom }; // Not laid out yet.
  const fit = free / 2 / unit / (narrow ? HALF.height : HALF.width);
  return {
    x: narrow ? 0 : (text.right + day.left - view.width) / unit,
    y: narrow ? (view.height - text.top - day.bottom) / unit : 0,
    zoom: Math.min(zoom, Math.max(0.28, fit)),
  };
}

/** Between the two sides the camera comes closer and rises, so the volume and both wall shadows show. */
export function turnedCamera(angle: number): Pick<Frame, 'between' | 'elevation' | 'distance'> {
  const between = Math.sin(clamp(angle) * Math.PI);
  return { between, elevation: 0.42 * between, distance: 60 * Math.pow(6.2 / 60, Math.pow(between, 0.45)) };
}

export function frameAt(
  scroll: number, chapters: readonly Chapter[], view: View, slot: Slot, rest: Slot,
  demo: DemoState, worlds: Readonly<Record<WorldName, World>>, order: readonly WorldName[],
): Frame {
  const chapter = chapterAt(scroll, chapters);
  const { kind, top, height } = chapters[chapter];
  const p = clamp((scroll - top) / height);

  const narrow = isNarrow(view);
  const { zoom } = rest;
  const beside: Point = [rest.x, rest.y];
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
    Object.assign(frame, memoryAt(p), {
      phrases: [demo.index, 0], morph: t, world: mixWorld(hero.world, worlds.memory, t),
      angle: mix(hero.angle, 0.2, t) + clamp((p - 0.16) / 0.74) * 0.16 * t,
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

  Object.assign(frame, turnedCamera(frame.angle));
  const { between } = frame;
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
  return smooth(0.08, 0.17, progress) * (1 - smooth(0.94, 0.99, progress));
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

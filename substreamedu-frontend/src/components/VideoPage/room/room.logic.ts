import { isInflectionOf } from '../../../utils/englishMorphology';
import { cleanSubtitleText } from '../../../utils/subtitleCleaner';

/** The page header, the side of the screen above it and the gaps between the parts of the room. */
const HEADER = 56;
const ABOVE = 26;
const TIMELINE = 58;
const SIDE = 258;
const EDGES = 92;

export interface RoomFrame {
  /** Is there a place for the tools beside the screen? Otherwise they stand under it. */
  readonly wide: boolean;
  readonly landscape: boolean;
  /** The height of the subtitle bar. It does not depend on the phrase, so nothing moves while the video plays. */
  readonly bar: number;
  /** What the screen has to leave free. */
  readonly vertical: number;
  readonly horizontal: number;
}

/** How much of the window the room needs around the video, so that the video, the phrase and the timeline are seen together. */
export function roomFrame(width: number, height: number, extra = 0): RoomFrame {
  const phone = width <= 768;
  const landscape = width >= 540 && height <= 510 && width > height * 1.3;
  if (landscape) return { landscape, wide: false, bar: height < 360 ? 82 : 104, vertical: HEADER + ABOVE + extra, horizontal: width / 2 };
  const wide = width >= 1140 && width > height * 1.3;
  const bar = phone ? (height < 700 ? 86 : 104) : height < 800 ? 82 : 98;
  if (wide) return { wide, landscape, bar, vertical: HEADER + ABOVE + bar + TIMELINE + extra + 22, horizontal: SIDE + EDGES };
  return { wide, landscape, bar, vertical: HEADER + ABOVE + 52 + bar + TIMELINE + 114 + extra, horizontal: phone ? 38 : EDGES };
}

/** An average letter of Sofia Sans 700, in ems. */
const LETTER = 0.51;
const LINE = 1.2;
const LARGEST = 32;
const SMALLEST = 14;

/** The largest size at which the whole phrase stands on the bar. */
export function phraseSize(text: string, width: number, height: number): number {
  const lines = text.split('\n');
  for (let size = LARGEST; size > SMALLEST; size -= 1) {
    const rows = lines.reduce((sum, line) => sum + Math.max(1, Math.ceil((line.length * LETTER * size) / Math.max(1, width))), 0);
    if (rows * size * LINE <= height) return size;
  }
  return SMALLEST;
}

const plain = (text: string) => cleanSubtitleText(text).replace(/\s+/g, ' ').trim().toLowerCase();

interface Cue { readonly text: string; readonly startTimeMs: number }

const wordsOf = (text: string) => new Set(text.split(/[^\p{L}\p{N}'’]+/u).filter(Boolean));

/** A saved sentence may take in the neighbouring cues or only a part of one. */
const MIN_SHARED = 0.6;
interface SavedWord { readonly highlightedText?: string; readonly context?: string }

/** A new cue list gets its own lookup. An immutable card keeps its first matching time across saves and seeks. */
export function createTimeline(cues: readonly Cue[] | null) {
  const times = new WeakMap<SavedWord, number | null>();
  const prepare = () => (cues ?? []).map(cue => {
    const text = plain(cue.text);
    return { text, words: wordsOf(text), time: cue.startTimeMs };
  });
  let phrases: ReturnType<typeof prepare> | undefined;

  function firstTime(card: SavedWord) {
    const cached = times.get(card);
    if (cached !== undefined) return cached;
    const word = plain(card.highlightedText ?? '');
    const context = plain(card.context ?? '');
    const sentence = wordsOf(context);
    if (!word || !sentence.size) return null;
    phrases ??= prepare();
    const spellings = [word];
    if (!context.includes(word) && /^[a-z]+$/.test(word)) {
      sentence.forEach(token => { if (isInflectionOf(token, word)) spellings.push(token); });
    }
    const match = phrases.find(({ text, words }) => {
      if (!spellings.some(form => text.includes(form))) return false;
      const shared = Array.from(words).filter(each => sentence.has(each)).length;
      return shared >= Math.min(words.size, sentence.size) * MIN_SHARED;
    });
    const time = match?.time ?? null;
    times.set(card, time);
    return time;
  }

  return (saved: readonly SavedWord[], duration: number): number[] => {
    if (!cues?.length || !(duration > 0)) return [];
    const moments = new Set<number>();
    for (const item of saved) {
      const time = firstTime(item);
      if (time === null || time > duration * 1000) continue;
      moments.add(Math.round(time * 10 / duration) / 100);
    }
    return Array.from(moments).sort((a, b) => a - b);
  };
}

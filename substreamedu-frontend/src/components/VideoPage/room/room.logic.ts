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

const wordsOf = (text: string) => plain(text).split(/[^\p{L}\p{N}'’]+/u).filter(Boolean);

/** How much of the shorter text has to match: a saved sentence may take in the neighbouring cues or only a part of one. */
const MIN_SHARED = 0.6;

/** Where on the timeline the phrases with saved words sound, in percent. */
export function savedMoments(
  cues: readonly Cue[] | null,
  saved: readonly { highlightedText?: string; context?: string }[],
  duration: number,
): number[] {
  if (!cues?.length || !saved.length || !(duration > 0)) return [];
  const phrases = cues.map(({ text, startTimeMs }) => ({ text: plain(text), words: new Set(wordsOf(text)), place: startTimeMs / 10 / duration }));
  const moments = new Set<number>();
  for (const { highlightedText = '', context = '' } of saved) {
    const word = plain(highlightedText);
    const sentence = new Set(wordsOf(context));
    if (!word || !sentence.size) continue;
    const phrase = phrases.find(({ text, words }) => {
      if (!text.includes(word)) return false;
      const shared = Array.from(words).filter(each => sentence.has(each)).length;
      return shared >= Math.min(words.size, sentence.size) * MIN_SHARED;
    });
    if (phrase && phrase.place <= 100) moments.add(Math.round(phrase.place * 100) / 100);
  }
  return Array.from(moments).sort((a, b) => a - b);
}

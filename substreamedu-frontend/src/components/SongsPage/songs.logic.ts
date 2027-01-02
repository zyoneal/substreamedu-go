import recommendedSongs from '../../data/recommendedSongs.json';
import type { EnhancedSong } from '../../services/EnhancedSongSearchService';
import type { TimedLyrics } from '../../services/FreeLyricsService';

export const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1'] as const;
export type Level = typeof LEVELS[number];

/** One song as a key of the equalizer. */
export interface SongKey {
  readonly id: string;
  readonly title: string;
  readonly artist: string;
  readonly picture?: string;
  /** Only a found song knows its video. */
  readonly found?: EnhancedSong;
}

export interface SongSet {
  readonly id: string;
  readonly keys: readonly SongKey[];
  /** Found songs have pictures, so there are fewer of them and they are wider. */
  readonly found: boolean;
}

export const levelSet = (level: Level): SongSet => ({
  id: level,
  found: false,
  keys: recommendedSongs[level].map(({ title, artist }) => ({ id: `${title}-${artist}`, title, artist })),
});

export const foundSet = (id: string, songs: readonly EnhancedSong[]): SongSet => ({
  id,
  found: true,
  keys: songs.map(song => ({ id: song.id, title: song.title, artist: song.artist, picture: song.metadata?.imageUrl, found: song })),
});

const lengthOf = (text: string) => Array.from(text).length;
/** The artist is written in letters half as large. */
const lengthOfKey = ({ title, artist }: SongKey) => Math.max(lengthOf(title), lengthOf(artist) * 0.5);

/** How high every key stands, 0 to 1: a longer name needs a higher key, found songs go down from the best match. */
export function heightsOf({ keys, found }: SongSet): number[] {
  const last = Math.max(1, keys.length - 1);
  if (found) return keys.map((_, index) => 1 - 0.6 * index / last);
  const heights: number[] = [];
  keys.map((key, index) => ({ index, length: lengthOfKey(key) }))
    .sort((a, b) => a.length - b.length || a.index - b.index)
    .forEach(({ index }, rank) => { heights[index] = rank / last; });
  return heights;
}

/** How much a key is lifted when the hand is over `at`, counted in keys. */
export const liftAt = (index: number, at: number) => Math.exp(-(((index - at) / 1.5) ** 2));

export function videoIdOf(url: string | undefined): string | null {
  return url?.match(/(?:[?&]v=|youtu\.be\/|\/embed\/)([\w-]+)/)?.[1] ?? null;
}

const WORD = /[\p{L}\p{M}\p{N}]+(?:['’-][\p{L}\p{M}\p{N}]+)*/gu;

/** The word that the letter at the offset belongs to. */
export function wordBounds(text: string, offset: number): [number, number] | null {
  for (const match of Array.from(text.matchAll(WORD))) {
    const start = match.index ?? 0;
    const end = start + match[0].length;
    if (offset >= start && offset <= end) return [start, end];
  }
  return null;
}

type CaretDocument = Document & {
  caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null;
};

/** Selects the word under a click or a tap, so that nobody has to drag over it. */
export function selectWordAt(x: number, y: number): boolean {
  const page = document as CaretDocument;
  const position = page.caretPositionFromPoint?.(x, y);
  const caret = position ? null : page.caretRangeFromPoint?.(x, y);
  const node = position?.offsetNode ?? caret?.startContainer;
  if (node?.nodeType !== Node.TEXT_NODE) return false;
  const bounds = wordBounds(node.textContent ?? '', position?.offset ?? caret?.startOffset ?? 0);
  if (!bounds) return false;
  const range = document.createRange();
  range.setStart(node, bounds[0]);
  range.setEnd(node, bounds[1]);
  // The caret goes to the nearest letter even when the press was beside the line.
  const near = Array.from(range.getClientRects()).some(({ left, right, top, bottom }) =>
    x >= left - 4 && x <= right + 4 && y >= top - 4 && y <= bottom + 4);
  if (!near) return false;
  const selection = window.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
  return true;
}

/** A video that is longer or shorter has another intro, so its lines would come at the wrong moment. */
const SAME_LENGTH_SECONDS = 2;
/** The player tells its time a little late, and eyes need a moment too. */
const LEAD_SECONDS = 0.2;

/** The timed text whose recording is as long as the video. */
export function versionFor(versions: readonly TimedLyrics[], length: number): TimedLyrics | null {
  const off = (version: TimedLyrics) => Math.abs(version.duration - length);
  const nearest = versions.reduce<TimedLyrics | null>((best, version) => best && off(best) <= off(version) ? best : version, null);
  return nearest && off(nearest) <= SAME_LENGTH_SECONDS ? nearest : null;
}

/** The last line that has begun, -1 before the first one. */
export function lineAt(lines: TimedLyrics['lines'], seconds: number): number {
  let line = -1;
  while (line + 1 < lines.length && lines[line + 1].at <= seconds + LEAD_SECONDS) line++;
  return line;
}

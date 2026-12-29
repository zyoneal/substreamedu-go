export type WordLevel = 'mastered' | 'learning' | 'new';

export interface CityWord {
  readonly id: number;
  readonly word: string;
  readonly meaning: string;
  readonly level: WordLevel;
  /** Successful repetitions so far. */
  readonly step: number;
}

export interface Building {
  readonly word: CityWord;
  readonly x: number;
  readonly z: number;
  readonly height: number;
  /** Distance to the main square. */
  readonly far: number;
}

/** The same threshold the dictionary has always used for a learned word. */
const MASTERED_STEPS = 5;
/** Four plots and a street. */
const PITCH = 1.32;
const STREET = 1.1;

export function levelOf(item: { status?: string; mastered?: boolean; repetitionLevel?: number; reviewCount?: number; totalReviews?: number }): WordLevel {
  const { status } = item;
  const steps = item.repetitionLevel ?? item.reviewCount ?? 0;
  if (status === 'learning') return 'learning';
  if (item.mastered || status === 'mastered' || steps >= MASTERED_STEPS) return 'mastered';
  return steps > 0 || (item.totalReviews ?? 0) > 0 || status === 'review' ? 'learning' : 'new';
}

interface LightItem {
  id: number; highlightedText?: string | null; translatedText?: string | null; definition?: string | null;
  status?: string; repetitionLevel?: number;
}

export const toCityWords = (items: readonly LightItem[]): CityWord[] => items.map(item => ({
  id: item.id,
  word: (item.highlightedText || '').trim(),
  meaning: item.translatedText?.trim() || item.definition?.trim() || '',
  level: levelOf(item),
  step: item.repetitionLevel ?? 0,
}));

export function countLevels(words: readonly CityWord[]): Record<WordLevel, number> {
  const counts = { mastered: 0, learning: 0, new: 0 };
  words.forEach(({ level }) => { counts[level] += 1; });
  return counts;
}

const noise = (a: number, b: number) => {
  const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5;
  return x - Math.floor(x);
};

const place = (index: number) => index * PITCH + Math.floor(index / 4) * STREET - PITCH * 1.5;

/** Learned words are towers, as tall as their text is long; words in progress grow with every repetition; new ones are empty plots. */
export function heightOf({ level, step, word }: CityWord): number {
  if (level === 'new') return 0.05;
  if (level === 'learning') return 0.8 + 0.34 * Math.min(step, MASTERED_STEPS - 1);
  return Math.min(6.4, Math.max(2.6, 0.6 + 0.36 * Array.from(word).length));
}

const RANK: Readonly<Record<WordLevel, number>> = { mastered: 0, learning: 1, new: 2 };

/** One building for every word. The best known ones stand around the main square. */
export function planCity(words: readonly CityWord[]): Building[] {
  const reach = Math.ceil(Math.sqrt(words.length) / 2) + 2;
  const plots: Array<{ x: number; z: number; far: number }> = [];
  for (let column = -reach; column <= reach; column += 1) {
    for (let row = -reach; row <= reach; row += 1) {
      const [x, z] = [place(column), place(row)];
      plots.push({ x, z, far: Math.hypot(x, z) + noise(column, row) * 1.6 });
    }
  }
  plots.sort((a, b) => a.far - b.far);
  return words.slice()
    .sort((a, b) => RANK[a.level] - RANK[b.level] || b.step - a.step || a.id - b.id)
    .map((word, i) => ({ word, ...plots[i], height: heightOf(word) }));
}

/** How far the built part of the city reaches, within what one look can take in. */
export function cityRadius(buildings: readonly Building[]): number {
  const built = buildings.filter(({ word }) => word.level !== 'new');
  const edge = (built.length >= 12 ? built : buildings).reduce((far, { x, z }) => Math.max(far, Math.hypot(x, z)), 0);
  return Math.min(16, Math.max(3.4, edge + 0.8));
}

export type Vector = readonly [number, number, number];

/** The nearest building on the way of a look from `from` in the direction `to`. */
export function hitBuilding(
  buildings: readonly Building[], from: Vector, to: Vector, heightAt: (index: number) => number = i => buildings[i].height,
): number {
  let nearest = Infinity;
  let hit = -1;
  buildings.forEach(({ x, z }, index) => {
    let enter = 0;
    let exit = nearest;
    const low = [x - 0.5, 0, z - 0.5];
    const high = [x + 0.5, heightAt(index), z + 0.5];
    for (let axis = 0; axis < 3; axis += 1) {
      const a = (low[axis] - from[axis]) / to[axis];
      const b = (high[axis] - from[axis]) / to[axis];
      enter = Math.max(enter, Math.min(a, b));
      exit = Math.min(exit, Math.max(a, b));
    }
    if (enter < exit) { nearest = enter; hit = index; }
  });
  return hit;
}

/** Words that fit a query: the best answer first. */
export function findWords(words: readonly CityWord[], query: string): CityWord[] {
  const wanted = query.trim().toLowerCase();
  if (!wanted) return [];
  const score = (text: string) => {
    const at = text.indexOf(wanted);
    if (at < 0) return 9;
    if (text === wanted) return 0;
    if (at === 0) return 1;
    return text[at - 1] === ' ' ? 2 : 3;
  };
  return words
    .map(item => ({ item, rank: Math.min(score(item.word.toLowerCase()), score(item.meaning.toLowerCase()) + 0.5) }))
    .filter(({ rank }) => rank < 9)
    .sort((a, b) => a.rank - b.rank || a.item.word.length - b.item.word.length || a.item.id - b.item.id)
    .map(({ item }) => item);
}

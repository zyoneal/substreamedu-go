export type BlockKind = 'mastered' | 'learning' | 'new';
export interface CityBlock { readonly column: number; readonly row: number; readonly kind: BlockKind; readonly floors: number }
export interface City { readonly blocks: readonly CityBlock[]; readonly wordsPerBlock: number }

const MAX_BLOCKS = 150;
const FLOORS: Readonly<Record<BlockKind, readonly [number, number]>> = { mastered: [2.4, 5.6], learning: [0.9, 1.8], new: [0.12, 0.12] };

const noise = (a: number, b: number) => {
  const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5;
  return x - Math.floor(x);
};

/** The dictionary as a city: mastered words are towers in the centre, new ones are empty plots at the edge. */
export function buildCity(words: Readonly<Record<BlockKind, number>>, limit = MAX_BLOCKS): City {
  const kinds: readonly BlockKind[] = ['mastered', 'learning', 'new'];
  const total = kinds.reduce((sum, kind) => sum + words[kind], 0);
  const wordsPerBlock = Math.max(1, Math.ceil(total / limit));
  const order = kinds.reduce<BlockKind[]>((all, kind) =>
    all.concat(Array.from({ length: Math.ceil(words[kind] / wordsPerBlock) }, () => kind)), []);
  const reach = Math.ceil(Math.sqrt(order.length)) + 1;
  const plots: Array<{ column: number; row: number; far: number }> = [];
  for (let column = -reach; column <= reach; column += 1) {
    for (let row = -reach; row <= reach; row += 1) {
      plots.push({ column, row, far: Math.hypot(column, row) + noise(column, row) * 0.9 });
    }
  }
  plots.sort((a, b) => a.far - b.far);
  const blocks = order.map((kind, i): CityBlock => {
    const { column, row } = plots[i];
    const [low, high] = FLOORS[kind];
    return { column, row, kind, floors: low + (high - low) * noise(row + 3, column + 7) };
  });
  // Painted from the back to the front.
  return { blocks: blocks.sort((a, b) => a.column + a.row - b.column - b.row), wordsPerBlock };
}

import type { Lines } from './stage';

/** Two texts cut out of one block. `height` is the share of the cube the letters fill, counted from the floor. */
export interface StagePair { readonly front: Lines; readonly side: Lines; readonly height: number }

/** Height divided by width of one undistorted extra condensed capital, and the share of the cube one of two rows takes. */
const LETTER = 1.84;
const ROW = 0.48;
/** How much taller than drawn the letters look best, and how far from it they are still easy to read. */
const IDEAL = 1.5;
const LIMIT = Math.log(2.3);

const width = (text: string) => Array.from(text).reduce((sum, letter) => sum + (letter >= '\u2E80' ? 2.4 : 1), 0);
const strain = (text: string, height: number) => Math.abs(Math.log(width(text) * height / LETTER / IDEAL));

/** Font size in cqw for the plain fallback. Allow two thirds of an em per condensed capital. */
export function flatWordLimit(text: string): number {
  return 150 / Math.max(1, ...text.split(/\s+/).map(width));
}

/** Bound the capital height by the space available per letter, including both rows when present. */
function faceHeight([first, second]: Lines): number {
  const cap = 1.62 / Math.max(width(first), width(second));
  return second ? cap / ROW : cap;
}

/** The first sense only, without notes in brackets and the closing punctuation, in capitals. */
export function carve(text: string, language: string): string {
  const sense = text.replace(/\([^)]*\)|\[[^\]]*\]/g, ' ').split(/[,;/\n]/).map(part => part.trim()).filter(Boolean)[0] || '';
  const clean = sense.replace(/^[\s"“”«»„¡¿'.…-]+|[\s"“”«»„!?.:…-]+$/g, '').replace(/\s+/g, ' ');
  return clean.toLocaleUpperCase(language === 'tr' ? 'tr' : undefined);
}

function twoRows(text: string): Lines | null {
  const words = text.split(' ');
  if (words.length < 2) return null;
  const options = words.slice(1).map((_, i): Lines => [words.slice(0, i + 1).join(' '), words.slice(i + 1).join(' ')]);
  const longest = (lines: Lines) => Math.max(width(lines[0]), width(lines[1]));
  return options.reduce((best, lines) => (longest(lines) < longest(best) ? lines : best));
}

/** Picks one row or two for both texts. Null: the letters would be too distorted to read. */
function layPair(front: string, side: string): StagePair | null {
  // Score line breaks independently of the final size so the same cards still qualify for 3D.
  const scoreHeight = Math.min(1, Math.max(0.42, 4 / Math.sqrt(width(front) * width(side))));
  let lines: [Lines, Lines] = [[front, ''], [side, '']];
  let score = Math.max(strain(front, scoreHeight), strain(side, scoreHeight));
  const rows = [front, side].map(twoRows);
  if (rows[0] || rows[1]) {
    // A single word next to two rows takes the full height of the block.
    const split: [Lines, Lines] = [rows[0] || lines[0], rows[1] || lines[1]];
    const worst = Math.max(...split.map(([first, second]) =>
      (second ? Math.max(strain(first, ROW), strain(second, ROW)) : strain(first, 1))));
    if (worst < score) {
      lines = split;
      score = worst;
    }
  }
  if (score > LIMIT) return null;
  return { front: lines[0], side: lines[1], height: Math.min(0.92, ...lines.map(faceHeight)) };
}

export function composePair(word: string, answer: string, language: string): StagePair | null {
  const front = carve(word, 'en');
  const side = carve(answer, language);
  return front && side && front !== side ? layPair(front, side) : null;
}

/** The phrase on both sides, for an answer that is too long to carve. */
export function composeWord(word: string): StagePair | null {
  const front = carve(word, 'en');
  return front ? layPair(front, front) : null;
}

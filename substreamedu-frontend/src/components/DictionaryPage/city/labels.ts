import { carve } from '../../PhraseStage/compose';
import type { CityWord } from './plan';

/** One text of the atlas, in texels. */
export const CELL = { width: 256, height: 32 } as const;
/** The text of the selected building, seen from close by. */
export const CLOSE = { width: 1024, height: 128 } as const;
type Size = typeof CELL | typeof CLOSE;
/** Shares of the cell height. */
const PAD = 0.09;
const LETTERS = 0.97;
const BASE = 0.83;
/** How much a long text may be narrowed before it is cut. */
const SQUEEZE = 1.5;

export interface Label { readonly canvas: HTMLCanvasElement; readonly aspect: number }

export function createLabelPainter(language: string) {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });

  /** Draws one text; longer ones end with an ellipsis, the page shows them in full. */
  const paint = (text: string, { width, height }: Size): Label => {
    if (canvas.width !== width) [canvas.width, canvas.height] = [width, height];
    if (!ctx) return { canvas, aspect: 1 };
    const pad = PAD * height;
    const room = width - pad * 2;
    ctx.fillStyle = 'black';
    ctx.fillRect(0, 0, width, height);
    ctx.font = `900 ${LETTERS * height}px 'Sofia Sans Extra Condensed', 'Sofia Sans Condensed', sans-serif`;
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = 'white';
    let line = text;
    while (line.length > 1 && ctx.measureText(line).width > room * SQUEEZE) line = line.slice(0, line.endsWith('…') ? -2 : -1).trimEnd() + '…';
    ctx.fillText(line, pad, BASE * height, room);
    return { canvas, aspect: Math.max(1, (ctx.measureText(line).width + pad * 2) / height) };
  };

  return {
    front: ({ word }: CityWord, size: Size) => paint(carve(word, 'en') || word, size),
    side: ({ word, meaning }: CityWord, size: Size) => paint(carve(meaning, language) || meaning || word, size),
  };
}

export const loadLabelFonts = (words: readonly CityWord[]) => {
  const text = Array.from(new Set(words.slice(0, 400).flatMap(({ word, meaning }) => Array.from((word + meaning).toUpperCase())))).join('');
  return document.fonts.load("900 62px 'Sofia Sans Extra Condensed'", text || 'A').catch(() => undefined);
};

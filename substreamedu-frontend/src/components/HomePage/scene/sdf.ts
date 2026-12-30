/** Side of the square distance field, in texels. */
export const FIELD_SIZE = 512;
const N = FIELD_SIZE;
const PAD = 22;
/** The usable part of each axis, after the border needed for distance sampling. */
export const INK_SPAN = (N - 2 * PAD) / N;
const GAP = 14;
const FAMILIES = ['Sofia Sans Extra Condensed', 'Sofia Sans Condensed', 'Sofia Sans'];
const DISPLAY_FONTS = FAMILIES.map(family => `900 200px "${family}"`);
const CARD_FONTS = ['750 200px "Sofia Sans"'];
/** Letters whose meaning is lost if the part above or below the capital height is cut off. */
const MARK_ABOVE = /[\u0300-\u0304\u0306-\u030C]/;
const MARK_BELOW = /[\u0327\u0328ЦЩ]/;

export const loadSceneFonts = (text: string): Promise<unknown> =>
  Promise.all(FAMILIES.map(family => document.fonts.load(`900 100px "${family}"`, text)));

/** Scripts without capitals: the whole height of the letters matters. */
const OTHER_SCRIPT = /[^\u0020-\u052F\u1E00-\u20CF]/;

/**
 * The hand-set, full-height scenes fill a square. Vocabulary cards use a shorter block
 * and a lighter weight so the counters in small letters stay open.
 */
function drawLines(ctx: CanvasRenderingContext2D, lines: readonly [string, string], height: number): Float32Array {
  const single = !lines[1];
  const card = height < 1;
  const block = Math.round((N - 2 * PAD) * height);
  const row = single ? block : Math.floor((block - GAP) / 2);
  const top = N - PAD - block;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = 'black';
  ctx.fillRect(0, 0, N, N);
  ctx.fillStyle = 'white';
  if (card && 'letterSpacing' in ctx) ctx.letterSpacing = '9px';
  lines.forEach((line, index) => {
    if (!line) return;
    const letters = line.normalize('NFD');
    const fits = (card ? CARD_FONTS : DISPLAY_FONTS).map(font => {
      ctx.font = font;
      const box = ctx.measureText(line);
      const cap = ctx.measureText('H').actualBoundingBoxAscent;
      const above = card || MARK_ABOVE.test(letters) || OTHER_SCRIPT.test(line) ? Math.max(cap, box.actualBoundingBoxAscent) : cap;
      const below = card || MARK_BELOW.test(letters) || OTHER_SCRIPT.test(line) ? Math.max(0, box.actualBoundingBoxDescent) : 0;
      const scaleY = row / (above + below);
      const scaleX = (N - 2 * PAD) / (box.actualBoundingBoxLeft + box.actualBoundingBoxRight);
      return { font, below, scaleX, scaleY, left: box.actualBoundingBoxLeft, stretch: Math.abs(Math.log(scaleX / scaleY)) };
    });
    const best = fits.reduce((a, b) => (b.stretch < a.stretch ? b : a));
    ctx.font = best.font;
    // Centre a shorter translation instead of stretching it across the whole face.
    const scaleX = card ? Math.min(best.scaleX, best.scaleY * 1.15) : best.scaleX;
    const inset = (N - 2 * PAD) * (1 - scaleX / best.scaleX) / 2;
    ctx.setTransform(scaleX, 0, 0, best.scaleY,
      PAD + inset + best.left * scaleX, top + row + index * (row + GAP) - best.below * best.scaleY);
    ctx.fillText(line, 0, 0);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  });
  const pixels = ctx.getImageData(0, 0, N, N).data;
  const ink = new Float32Array(N * N);
  for (let y = 0; y < N; y += 1) {
    // Round letters overshoot the row; both texts must occupy exactly the same rows.
    if (y < top || y >= N - PAD || (!single && y >= top + row && y < top + row + GAP)) continue;
    for (let x = 0; x < N; x += 1) ink[y * N + x] = pixels[(y * N + x) * 4] / 255;
  }
  return ink;
}

/** Exact squared distance transform (Felzenszwalb & Huttenlocher), in place. */
function distanceTransform(field: Float64Array): void {
  const hull = new Int32Array(N);
  const bounds = new Float64Array(N + 1);
  const line = new Float64Array(N);
  const run = (offset: number, stride: number) => {
    let k = 0;
    hull[0] = 0;
    bounds[0] = -Infinity;
    bounds[1] = Infinity;
    for (let q = 0; q < N; q += 1) line[q] = field[offset + q * stride];
    for (let q = 1; q < N; q += 1) {
      let s: number;
      for (;;) {
        const r = hull[k];
        s = (line[q] + q * q - line[r] - r * r) / (2 * q - 2 * r);
        if (s > bounds[k]) break;
        k -= 1;
      }
      k += 1;
      hull[k] = q;
      bounds[k] = s;
      bounds[k + 1] = Infinity;
    }
    k = 0;
    for (let q = 0; q < N; q += 1) {
      while (bounds[k + 1] < q) k += 1;
      const r = hull[k];
      field[offset + q * stride] = (q - r) * (q - r) + line[r];
    }
  };
  for (let x = 0; x < N; x += 1) run(x, N);
  for (let y = 0; y < N; y += 1) run(y * N, 1);
}

/** Two box blurs remove stair steps on slanted strokes and leave a soft bevel. */
function soften(field: Float32Array, radius: number): void {
  const temp = new Float32Array(N * N);
  const blur = (from: Float32Array, to: Float32Array, stride: number, next: number) => {
    for (let l = 0; l < N; l += 1) {
      const at = (j: number) => from[l * next + Math.min(N - 1, Math.max(0, j)) * stride];
      let sum = 0;
      for (let j = -radius; j <= radius; j += 1) sum += at(j);
      for (let j = 0; j < N; j += 1) {
        to[l * next + j * stride] = sum / (2 * radius + 1);
        sum += at(j + radius + 1) - at(j - radius);
      }
    }
  };
  for (let pass = 0; pass < 2; pass += 1) {
    blur(field, temp, 1, N);
    blur(temp, field, N, 1);
  }
}

/** Signed distance to the letters in units of the square's side, bottom row first as WebGL expects. */
export function textField(lines: readonly [string, string], height = 1): Float32Array {
  if (!lines[0]) return new Float32Array(N * N).fill(1); // No letters anywhere.
  const canvas = document.createElement('canvas');
  canvas.width = N;
  canvas.height = N;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('2D canvas is unavailable');
  const ink = drawLines(ctx, lines, height);
  const outside = new Float64Array(N * N);
  const inside = new Float64Array(N * N);
  const far = 1e8;
  ink.forEach((value, i) => {
    outside[i] = value >= 1 ? 0 : value <= 0 ? far : Math.max(0, 0.5 - value) ** 2;
    inside[i] = value >= 1 ? far : value <= 0 ? 0 : Math.max(0, value - 0.5) ** 2;
  });
  distanceTransform(outside);
  distanceTransform(inside);
  const field = new Float32Array(N * N);
  for (let y = 0; y < N; y += 1) {
    for (let x = 0; x < N; x += 1) {
      const i = y * N + x;
      field[(N - 1 - y) * N + x] = (Math.sqrt(outside[i]) - Math.sqrt(inside[i])) / N;
    }
  }
  const rowHeight = height / (lines[1] ? 2 : 1);
  soften(field, rowHeight < 0.35 ? 1 : 3);
  return field;
}

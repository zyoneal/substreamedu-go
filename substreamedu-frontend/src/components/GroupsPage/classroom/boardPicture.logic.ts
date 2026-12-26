type Raw = Record<string, unknown>;

export interface Shape {
  readonly id: string;
  readonly type: 'text' | 'rectangle' | 'ellipse' | 'path';
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  /** Degrees around the middle. */
  readonly turn: number;
  readonly stroke: string;
  readonly fill: string;
  readonly line: number;
  readonly lines: readonly string[];
  readonly size: number;
  readonly step: number;
  readonly path: string;
}

/** So many shapes are enough to recognize a board. */
const MOST = 400;
const number = (value: unknown, other = 0) => (typeof value === 'number' && Number.isFinite(value) ? value : other);
/** The board is written by people: only a plain color gets into the picture. */
const color = (value: unknown, other: string) => (typeof value === 'string' && /^(#[\da-f]{3,8}|[a-z]+)$/i.test(value) ? value : other);

function pathOf(type: unknown, raw: Raw, x: number, y: number, width: number, height: number): string {
  if (type === 'diamond') return `M${x + width / 2} ${y}L${x + width} ${y + height / 2}L${x + width / 2} ${y + height}L${x} ${y + height / 2}Z`;
  const points = (Array.isArray(raw.points) ? raw.points : []).filter(Array.isArray);
  const at = points.map(([left, top]) => [x + number(left), y + number(top)]);
  const line = at.map(([left, top], index) => `${index ? 'L' : 'M'}${left.toFixed(1)} ${top.toFixed(1)}`).join('');
  if (type !== 'arrow' || at.length < 2) return line;
  const [[fromX, fromY], [toX, toY]] = at.slice(-2);
  const angle = Math.atan2(toY - fromY, toX - fromX);
  const wing = (turn: number) => `${(toX - 16 * Math.cos(angle + turn)).toFixed(1)} ${(toY - 16 * Math.sin(angle + turn)).toFixed(1)}`;
  return `${line}M${wing(0.5)}L${toX.toFixed(1)} ${toY.toFixed(1)}L${wing(-0.5)}`;
}

/** The elements of an Excalidraw scene as plain shapes and the box around them. */
export function picture(elements: readonly Raw[]): { readonly box: readonly [number, number, number, number]; readonly shapes: readonly Shape[] } {
  const shapes: Shape[] = [];
  let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const raw of elements) {
    if (shapes.length === MOST) break;
    if (!raw || raw.isDeleted) continue;
    const { type } = raw;
    const [x, y, width, height] = [number(raw.x), number(raw.y), number(raw.width), number(raw.height)];
    const text = typeof raw.text === 'string' ? raw.text : '';
    const path = ['diamond', 'line', 'arrow', 'freedraw'].includes(String(type)) ? pathOf(type, raw, x, y, width, height) : '';
    if (!(type === 'text' ? text.trim() : type === 'rectangle' || type === 'ellipse' || path)) continue;
    const size = number(raw.fontSize, 20);
    shapes.push({
      id: `${shapes.length}`,
      type: type === 'text' || type === 'rectangle' || type === 'ellipse' ? type : 'path',
      x, y, width, height, path, size,
      turn: number(raw.angle) * 180 / Math.PI,
      stroke: color(raw.strokeColor, 'currentColor'),
      fill: type === 'freedraw' || type === 'arrow' ? 'none' : color(raw.backgroundColor, 'none'),
      line: Math.max(1, number(raw.strokeWidth, 1)) * 1.6,
      lines: text.split('\n'),
      step: size * number(raw.lineHeight, 1.25),
    });
    // A line may go to the left of its beginning.
    const points = path && Array.isArray(raw.points) ? raw.points.filter(Array.isArray) : [];
    const across = points.length ? points.map(point => x + number(point[0])) : [x, x + width];
    const down = points.length ? points.map(point => y + number(point[1])) : [y, y + height];
    left = Math.min(left, ...across); right = Math.max(right, ...across);
    top = Math.min(top, ...down); bottom = Math.max(bottom, ...down);
  }
  if (!shapes.length) return { box: [0, 0, 1, 1], shapes };
  const edge = 6;
  return { box: [left - edge, top - edge, Math.max(1, right - left) + edge * 2, Math.max(1, bottom - top) + edge * 2], shapes };
}

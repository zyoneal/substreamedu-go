import type { Vector } from './plan';

/** Narrow lens: close to the drawn city of the dashboard, but with depth. */
const LENS = 1 / Math.tan((26 * Math.PI) / 360);

export interface Look {
  readonly yaw: number;
  readonly tilt: number;
  readonly distance: number;
  /** What the camera looks at. */
  readonly focus: Vector;
  /** Where on the canvas that point is: -1..1 from left to right and from bottom to top. */
  readonly shift: readonly [number, number];
  /** Width of the canvas divided by its height. */
  readonly aspect: number;
}

/** The distance from which `radius` takes `share` of the canvas height. */
export const distanceFor = (radius: number, share: number): number => radius * LENS / Math.max(0.05, share);

const axes = ({ yaw, tilt }: Look) => ({
  right: [Math.cos(yaw), 0, -Math.sin(yaw)] as const,
  up: [-Math.sin(yaw) * Math.sin(tilt), Math.cos(tilt), -Math.cos(yaw) * Math.sin(tilt)] as const,
  back: [Math.sin(yaw) * Math.cos(tilt), Math.sin(tilt), Math.cos(yaw) * Math.cos(tilt)] as const,
});

export function eyeOf(look: Look): Vector {
  const { back } = axes(look);
  return [0, 1, 2].map(i => look.focus[i] + back[i] * look.distance) as unknown as Vector;
}

/** Column-major view and projection in one matrix. */
export function viewMatrix(look: Look): Float32Array {
  const { right, up, back } = axes(look);
  const eye = eyeOf(look);
  const { distance, aspect, shift } = look;
  const near = Math.max(0.3, distance * 0.08);
  const far = distance * 4 + 60;
  const dot = (a: readonly number[], b: readonly number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const rows = [
    [...right.map((v, i) => v * LENS / aspect - back[i] * shift[0]), -dot(right, eye) * LENS / aspect + dot(back, eye) * shift[0]],
    [...up.map((v, i) => v * LENS - back[i] * shift[1]), -dot(up, eye) * LENS + dot(back, eye) * shift[1]],
    [...back.map(v => v * (far + near) / (near - far)), -dot(back, eye) * (far + near) / (near - far) + 2 * far * near / (near - far)],
    [...back.map(v => -v), dot(back, eye)],
  ];
  return new Float32Array([0, 1, 2, 3].flatMap(column => rows.map(row => row[column])));
}

/** Direction from the camera through a point of the canvas (-1..1). */
export function rayThrough(look: Look, x: number, y: number): Vector {
  const { right, up, back } = axes(look);
  const across = (x - look.shift[0]) * look.aspect / LENS;
  const along = (y - look.shift[1]) / LENS;
  return [0, 1, 2].map(i => right[i] * across + up[i] * along - back[i] || 1e-9) as unknown as Vector;
}

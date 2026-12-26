/** The drum has ten sides: enough to look round, wide enough for a name. */
export const SIDES = 10;
/** From one side to the next one, in degrees. */
export const STEP = 360 / SIDES;

/** Which file every side of the drum carries when `chosen` stands in front: four go before it and five after it. */
export function sidesOf<T>(files: readonly T[], chosen: number): (number | null)[] {
  return Array.from({ length: SIDES }, (_, side) => {
    const away = (((side - chosen) % SIDES) + SIDES) % SIDES;
    const at = chosen + (away > SIDES / 2 ? away - SIDES : away);
    return at >= 0 && at < files.length ? at : null;
  });
}

/** Corners of the end of the drum, for clip-path: a side stands in front, not a corner. */
export const END_SHAPE = `polygon(${Array.from({ length: SIDES }, (_, corner) => {
  const angle = ((corner + 0.5) * 2 * Math.PI) / SIDES;
  return `${(50 + 50 * Math.cos(angle)).toFixed(2)}% ${(50 + 50 * Math.sin(angle)).toFixed(2)}%`;
}).join(', ')})`;

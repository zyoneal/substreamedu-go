/** How high a number stands on the bench, in heights of the scene: ten times more words are a step up, so ten and ten thousand both fit. */
export const stackHeight = (count: number): number =>
    0.2 + 0.08 * Math.min(5, Math.log10(Math.max(0, count) + 1));

/** How much of a limit is used, 0 to 1. */
export const usedShare = (count: number, limit: number): number =>
    Math.min(1, Math.max(0, count) / limit);

/** The largest letters, in widths of the solid, that keep a number in one line. */
export const numberSize = (text: string): number =>
    0.86 / (Math.max(2, Array.from(text).length) * 0.46);

/** The largest letters, in widths of the solid, that never break the longest word of a label. */
export const wordSize = (label: string): number =>
    0.86 / (Math.max(...label.split(/\s+/).map(word => Array.from(word).length)) * 0.58);

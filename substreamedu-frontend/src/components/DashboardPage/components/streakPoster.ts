import type { RoomColor } from '../../LearningPage/room/room.logic';
import { toneOf } from '../../LearningPage/room/room.logic';

export type PosterRoom = Extract<RoomColor, 'open' | 'video' | 'film' | 'city'>;
export const POSTER_ROOMS: readonly PosterRoom[] = ['open', 'video', 'film', 'city'];

export interface Poster {
    room: PosterRoom;
    headline: string;
    label: string;
    motto: string;
    week: readonly { letter: string; isActive: boolean }[];
    stats: readonly { label: string; value: string }[];
}

export const POSTER_WIDTH = 1080;
export const POSTER_HEIGHT = 1350;
const LEFT = 84;
const WIDE = POSTER_WIDTH - LEFT * 2;
const DEPTH = 58;
const TEXT = '"Sofia Sans", sans-serif';
const WALL = '"Sofia Sans Extra Condensed", "Sofia Sans", sans-serif';

/** Canvas does not wait for a font, so the poster is drawn again once these have come. */
export const loadPosterFonts = (text: string) => Promise.all([
    document.fonts?.load(`900 100px ${WALL}`, text),
    document.fonts?.load(`700 40px ${TEXT}`, text),
]);

/** Draws the progress as a thick number on the floor of a colored room, the same as the phrase on the dashboard. */
export function drawPoster(canvas: HTMLCanvasElement, { room, headline, label, motto, week, stats }: Poster): boolean {
    canvas.width = POSTER_WIDTH;
    canvas.height = POSTER_HEIGHT;
    const ctx = canvas.getContext('2d');
    if (!ctx) return false;
    const tokens = getComputedStyle(document.documentElement);
    const color = (name: string) => tokens.getPropertyValue(name).trim();
    const wall = color(`--scene-${room}-room`);
    const front = color(`--scene-${room}-front`);
    const side = color(`--scene-${room}-side`);
    const ink = toneOf(room) === 'light' ? color('--scene-memory-front') : color('--scene-memory-top');

    const write = (text: string, x: number, y: number, size: number, weight = 700, widest = WIDE) => {
        ctx.font = `${weight} ${size}px ${TEXT}`;
        const wide = ctx.measureText(text).width;
        if (wide > widest) ctx.font = `${weight} ${Math.floor(size * widest / wide)}px ${TEXT}`;
        ctx.fillText(text, x, y);
    };

    ctx.fillStyle = wall;
    ctx.fillRect(0, 0, POSTER_WIDTH, POSTER_HEIGHT);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = ink;
    write('SubStreamEdu', LEFT, 124, 44, 900);

    // The number: as large as the wall allows, its thickness goes down and to the right.
    ctx.font = `900 100px ${WALL}`;
    const size = Math.min(640, 100 * (WIDE - DEPTH) / Math.max(1, ctx.measureText(headline).width));
    const floor = 690;
    ctx.font = `900 ${size}px ${WALL}`;
    ctx.fillStyle = side;
    for (let step = DEPTH; step > 0; step -= 1) ctx.fillText(headline, LEFT + step, floor + step * 0.7);
    ctx.fillStyle = front;
    ctx.fillText(headline, LEFT, floor);

    ctx.fillStyle = ink;
    write(label, LEFT, 836, 76, 900);
    if (motto) write(motto, LEFT, 896, 38, 600);

    const step = WIDE / 7;
    week.forEach(({ letter, isActive }, index) => {
        const box = step - 14;
        const x = LEFT + index * step;
        ctx.globalAlpha = isActive ? 1 : 0.18;
        ctx.fillStyle = ink;
        ctx.fillRect(x, 948, box, box);
        ctx.globalAlpha = 1;
        ctx.fillStyle = isActive ? wall : ink;
        ctx.textAlign = 'center';
        write(letter, x + box / 2, 948 + box / 2 + 16, 46, 800);
    });
    ctx.textAlign = 'left';
    ctx.fillStyle = ink;
    if (stats.length) ctx.fillRect(LEFT, 1112, WIDE, 4);
    stats.forEach((stat, index) => {
        const column = WIDE / stats.length;
        write(stat.value, LEFT + column * index, 1186, 66, 900, column - 24);
        write(stat.label, LEFT + column * index, 1226, 30, 600, column - 24);
    });
    write('substreamedu.com', LEFT, 1300, 32, 700);
    return true;
}

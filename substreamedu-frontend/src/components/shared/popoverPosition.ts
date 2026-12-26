import type { SelectionPosition } from '../VideoPage/types';

type Box = Pick<DOMRect, 'left' | 'top' | 'bottom' | 'width'>;

interface Options {
    /** What must stay in sight next to the word, such as the whole subtitle. By default the word itself. */
    block?: Pick<DOMRect, 'top' | 'bottom'>;
    /** The side the popover already stands on: it does not jump over the word while the page is scrolled. */
    showBelow?: boolean;
}

/** Room for the translation with its details. */
const ROOM = 340;
const LEAST = 150;
const GAP = 8;
/** The upper side of the bar rises over the popover and must not lie on the word. */
const LID = 16;
const HEADER = 64;

/** Where the translation of a word stands: above it, or below when there is more room or a finger covers the text. */
export function popoverPosition(word: Box | null, { block, showBelow }: Options = {}): SelectionPosition | null {
    if (!word || word.width === 0) return null;
    const parent = (document.fullscreenElement || document.body).getBoundingClientRect();
    const { top, bottom } = block ?? word;
    const above = top - GAP - (document.fullscreenElement ? GAP : HEADER);
    const below = window.innerHeight - bottom - 2 * GAP - LID;
    const touch = window.matchMedia?.('(pointer: coarse)')?.matches ?? false;
    const roomy = touch ? below >= ROOM : above < ROOM && below > above;
    const isBelow = showBelow ?? (roomy || (touch && below > above));
    return {
        x: word.left - parent.left + word.width / 2,
        y: (isBelow ? bottom + GAP + LID : top - GAP) - parent.top,
        showBelow: isBelow,
        maxHeight: Math.max(isBelow ? below : above, LEAST),
    };
}

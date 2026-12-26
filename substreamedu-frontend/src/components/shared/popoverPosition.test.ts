import { popoverPosition } from './popoverPosition';

const word = (top: number, width = 50) => ({ left: 200, top, bottom: top + 20, width });

describe('popoverPosition', () => {
    const height = window.innerHeight;
    beforeEach(() => { window.innerHeight = 800; });
    afterEach(() => { window.innerHeight = height; });

    it('needs a visible word', () => {
        expect(popoverPosition(null)).toBeNull();
        expect(popoverPosition(word(100, 0))).toBeNull();
    });

    it('stands above the word while there is room', () => {
        expect(popoverPosition(word(500))).toEqual({ x: 225, y: 492, showBelow: false, maxHeight: 428 });
    });

    it('stands below a word at the top of the window', () => {
        expect(popoverPosition(word(100))).toEqual({ x: 225, y: 144, showBelow: true, maxHeight: 648 });
    });

    it('leaves the whole subtitle in sight', () => {
        expect(popoverPosition(word(620), { block: { top: 560, bottom: 700 } })).toMatchObject({ y: 552, showBelow: false });
    });

    it('stays on its side while the page is scrolled', () => {
        expect(popoverPosition(word(100), { showBelow: false })).toMatchObject({ y: 92, showBelow: false, maxHeight: 150 });
    });
});

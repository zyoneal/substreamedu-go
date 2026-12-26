import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { WordTooltip } from './WordTooltip';

describe('WordTooltip', () => {
    const size = (width: number, height: number) => {
        jest.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(width);
        jest.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(height);
    };
    beforeEach(() => { window.innerWidth = 390; });
    afterEach(() => jest.restoreAllMocks());

    it('stands above the middle of the word', () => {
        size(100, 34);
        render(<WordTooltip tooltip={{ text: 'вагатися', x: 200, y: 300 }} />);
        expect(screen.getByRole('tooltip')).toHaveStyle({ left: '150px', top: '260px' });
    });

    it.each([[20, '12px'], [380, '18px']])('stays inside the window at a word near its edge (%i)', (x, left) => {
        size(360, 54);
        render(<WordTooltip tooltip={{ text: 'довгий переклад', x, y: 10 }} />);
        expect(screen.getByRole('tooltip')).toHaveStyle({ left, top: '12px' });
    });

    it('goes away when the page is scrolled and comes back for the next word', () => {
        const { rerender } = render(<WordTooltip tooltip={{ text: 'раз', x: 200, y: 300 }} />);
        fireEvent.scroll(window);
        expect(screen.queryByRole('tooltip')).toBeNull();
        rerender(<WordTooltip tooltip={{ text: 'два', x: 200, y: 300 }} />);
        expect(screen.getByRole('tooltip')).toHaveTextContent('два');
    });
});

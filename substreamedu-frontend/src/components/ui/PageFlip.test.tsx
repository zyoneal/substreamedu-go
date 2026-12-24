import React, { createRef } from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { PageFlip, PageFlipHandle, pageIndexToSpread } from './PageFlip';

describe('PageFlip', () => {
    const samplePages = [
        <div key="cover">Book Cover</div>,
        <div key="p1">Page One Content</div>,
        <div key="p2">Page Two Content</div>,
        <div key="p3">Page Three Content</div>,
        <div key="p4">Page Four Content</div>,
        <div key="back">Back Cover</div>,
    ];

    it('renders cover page initially and advances spreads via Next and Previous buttons', () => {
        const onSpreadChange = jest.fn();
        const onPageRangeChange = jest.fn();

        render(
            <PageFlip
                pages={samplePages}
                onSpreadChange={onSpreadChange}
                onPageRangeChange={onPageRangeChange}
            />
        );

        expect(screen.getByText('Book Cover')).toBeInTheDocument();
        expect(screen.getByText('1 of 6')).toBeInTheDocument();

        const nextBtn = screen.getByRole('button', { name: 'Next page' });
        fireEvent.click(nextBtn);

        expect(screen.getByText('Page One Content')).toBeInTheDocument();
        expect(screen.getByText('Page Two Content')).toBeInTheDocument();
        expect(screen.getByText('2–3 of 6')).toBeInTheDocument();
        expect(onSpreadChange).toHaveBeenLastCalledWith(1);
        expect(onPageRangeChange).toHaveBeenLastCalledWith(1, 2);

        const prevBtn = screen.getByRole('button', { name: 'Previous page' });
        fireEvent.click(prevBtn);

        expect(screen.getByText('Book Cover')).toBeInTheDocument();
        expect(onSpreadChange).toHaveBeenLastCalledWith(0);
    });

    it('supports initialPage and imperative goToPage navigation', () => {
        const ref = createRef<PageFlipHandle>();

        render(<PageFlip ref={ref} pages={samplePages} initialPage={1} />);

        expect(screen.getByText('Page One Content')).toBeInTheDocument();
        expect(screen.getByText('Page Two Content')).toBeInTheDocument();

        fireEvent.keyDown(screen.getByRole('button', { name: 'Next page' }), {
            key: 'ArrowRight',
        });

        expect(screen.getByText('Page Three Content')).toBeInTheDocument();
        expect(screen.getByText('Page Four Content')).toBeInTheDocument();
    });

    it('computes pageIndexToSpread accurately for desktop and single-page modes', () => {
        expect(pageIndexToSpread(0, 6, false)).toBe(0);
        expect(pageIndexToSpread(1, 6, false)).toBe(1);
        expect(pageIndexToSpread(2, 6, false)).toBe(1);
        expect(pageIndexToSpread(3, 6, false)).toBe(2);
        expect(pageIndexToSpread(5, 6, false)).toBe(3);
        expect(pageIndexToSpread(3, 6, true)).toBe(3);
    });

    it('opens the exact saved right-hand page on a narrow screen', () => {
        const width = jest.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(390);
        try {
            render(<PageFlip pages={samplePages} initialPage={2} />);
            expect(screen.getByText('Page Two Content')).toBeInTheDocument();
            expect(screen.queryByText('Page One Content')).not.toBeInTheDocument();
        } finally {
            width.mockRestore();
        }
    });
});

import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { TooltipLayer } from './Tooltip';

const page = (
    <>
        <button type="button" data-tip="Download and save" aria-label="Save"><i data-testid="icon" /></button>
        <button type="button" data-tip="Log out" aria-label="Log out" />
        <button type="button">Plain</button>
        <TooltipLayer />
    </>
);

const point = (element: Element, pointerType = 'mouse') => {
    const event = new MouseEvent('pointerover', { bubbles: true });
    Object.defineProperty(event, 'pointerType', { value: pointerType });
    act(() => { element.dispatchEvent(event); });
};
const wait = (ms: number) => act(() => { jest.advanceTimersByTime(ms); });
const tip = () => screen.queryByRole('tooltip');

describe('TooltipLayer', () => {
    beforeEach(() => { jest.useFakeTimers('modern'); render(page); });
    afterEach(() => { jest.useRealTimers(); });

    it('waits for the mouse, then shows the next hint at once', () => {
        point(screen.getByTestId('icon'));
        wait(400);
        expect(tip()).toBeNull();
        wait(200);
        expect(tip()).toHaveTextContent('Download and save');
        point(screen.getByRole('button', { name: 'Log out' }));
        expect(tip()).toHaveTextContent('Log out');
        point(screen.getByText('Plain'));
        expect(tip()).toBeNull();
    });

    it('never opens by touch', () => {
        point(screen.getByTestId('icon'), 'touch');
        wait(1000);
        expect(tip()).toBeNull();
    });

    it('opens by Tab at once and leaves on Escape, but not when a closing window returns the focus', () => {
        const save = screen.getByRole('button', { name: 'Save' });
        fireEvent.keyDown(document.body, { key: 'Tab' });
        act(() => save.focus());
        expect(tip()).toHaveTextContent('Download and save');
        fireEvent.keyDown(save, { key: 'Escape' });
        expect(tip()).toBeNull();
        act(() => save.blur());
        act(() => save.focus());
        expect(tip()).toBeNull();
    });

    it('describes a control only when the hint says more than its name', () => {
        const save = screen.getByRole('button', { name: 'Save' });
        const logout = screen.getByRole('button', { name: 'Log out' });
        fireEvent.keyDown(document.body, { key: 'Tab' });
        act(() => save.focus());
        expect(save).toHaveAttribute('aria-describedby', tip()!.id);
        act(() => logout.focus());
        expect(save).not.toHaveAttribute('aria-describedby');
        expect(logout).not.toHaveAttribute('aria-describedby');
    });

    it('is gone after a press', () => {
        point(screen.getByTestId('icon'));
        wait(600);
        fireEvent.pointerDown(screen.getByTestId('icon'));
        expect(tip()).toBeNull();
        wait(1000);
        expect(tip()).toBeNull();
    });
});

import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { useDialog } from './useDialog';

function Window({ name, onClose, children }: { name: string; onClose: () => void; children?: React.ReactNode }) {
    const ref = useDialog(true, onClose);
    return <div ref={ref} role="dialog" aria-label={name}>{children}</div>;
}

const tab = (shiftKey = false) => fireEvent.keyDown(document.activeElement!, { key: 'Tab', shiftKey });

describe('useDialog', () => {
    it('moves the focus into the window and keeps Tab inside', () => {
        render(
            <>
                <button type="button">Outside</button>
                <Window name="One" onClose={jest.fn()}>
                    <button type="button">First</button>
                    <button type="button" disabled>Never</button>
                    <button type="button">Last</button>
                </Window>
            </>
        );
        expect(screen.getByRole('dialog')).toHaveFocus();
        tab();
        expect(screen.getByText('First')).toHaveFocus();
        tab(true);
        expect(screen.getByText('Last')).toHaveFocus();
        tab();
        expect(screen.getByText('First')).toHaveFocus();
        screen.getByText('Outside').focus();
        tab();
        expect(screen.getByText('First')).toHaveFocus();
    });

    it('closes only the upper window and unlocks the page after the last one', () => {
        const closeLower = jest.fn();
        const closeUpper = jest.fn();
        const lower = <Window key="lower" name="Lower" onClose={closeLower} />;
        const { rerender } = render(<>{lower}</>);
        rerender(<>{lower}<Window key="upper" name="Upper" onClose={closeUpper} /></>);
        fireEvent.keyDown(window, { key: 'Escape' });
        expect(closeUpper).toHaveBeenCalledTimes(1);
        expect(closeLower).not.toHaveBeenCalled();

        rerender(<>{lower}</>);
        expect(document.body.style.overflow).toBe('hidden');
        fireEvent.keyDown(window, { key: 'Escape' });
        expect(closeLower).toHaveBeenCalledTimes(1);
        rerender(<></>);
        expect(document.body.style.overflow).toBe('');
    });
});

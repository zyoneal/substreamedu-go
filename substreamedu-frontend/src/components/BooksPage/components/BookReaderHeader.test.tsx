import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { IntlProvider } from 'react-intl';
import { MemoryRouter } from 'react-router-dom';
import BookReaderHeader from './BookReaderHeader';

const header = (props: Partial<React.ComponentProps<typeof BookReaderHeader>> = {}) => (
    <MemoryRouter>
        <IntlProvider locale="en" messages={{}}>
            <BookReaderHeader bookTitle="Tom" chapterTitle="One" chapterPosition="1 / 3" fontSize={18} isFocusMode={false}
                onChangeFontSize={jest.fn()} onToggleFocusMode={jest.fn()} onToggleDrawer={jest.fn()} {...props} />
        </IntlProvider>
    </MemoryRouter>
);

it('names every tool without its text: on a phone only the icons are left', () => {
    const onToggleFocusMode = jest.fn();
    const { rerender } = render(header({ onToggleFocusMode }));
    [...screen.getAllByRole('button'), screen.getByRole('link')].forEach(tool => {
        expect(tool.getAttribute('aria-label')).toBeTruthy();
    });
    fireEvent.click(screen.getByLabelText('Switch off the light'));
    expect(onToggleFocusMode).toHaveBeenCalledTimes(1);
    rerender(header({ isFocusMode: true }));
    expect(screen.getByLabelText('Switch on the light')).toBeInTheDocument();
});

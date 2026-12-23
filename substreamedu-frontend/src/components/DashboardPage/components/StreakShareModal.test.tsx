import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { IntlProvider } from 'react-intl';
import { getLocaleMessages } from '../../../locales/homeTranslations';
import { StreakShareModal } from './StreakShareModal';

it('shares vocabulary instead of a zero streak in the preview and text', () => {
    render(<IntlProvider locale="uk" messages={getLocaleMessages('uk')}>
        <StreakShareModal isOpen onClose={jest.fn()} streakDays={0} totalWords={9035} learningWords={706} dueToday={50} />
    </IntlProvider>);
    const dialog = screen.getByRole('dialog', { name: 'Поділитися прогресом' });
    expect(dialog).not.toHaveTextContent(/streak|\b0\b/i);
    expect(screen.getByText('слів')).toBeInTheDocument();
    expect(screen.getAllByText(/9\s?035/)).toHaveLength(1);
    const open = jest.spyOn(window, 'open').mockImplementation(() => null);
    try {
        fireEvent.click(screen.getByText('Telegram'));
        const text = new URL(String(open.mock.calls[0][0])).searchParams.get('text');
        expect(text).toMatch(/9\s?035 слів/);
        expect(text).not.toMatch(/streak|Day 0/i);
    } finally {
        open.mockRestore();
    }
});

it('keeps the streak for active learners and skips empty metrics', () => {
    render(<IntlProvider locale="uk" messages={getLocaleMessages('uk')}>
        <StreakShareModal isOpen onClose={jest.fn()} streakDays={3} totalWords={42} learningWords={0} dueToday={0} />
    </IntlProvider>);
    expect(screen.getByText('3')).toBeInTheDocument();
    expect(screen.getByText('дні поспіль')).toBeInTheDocument();
    expect(screen.getByText('42')).toBeInTheDocument();
    expect(screen.queryByText('0')).toBeNull();
});

it('does not offer an empty progress poster', () => {
    render(<IntlProvider locale="uk" messages={getLocaleMessages('uk')}>
        <StreakShareModal isOpen onClose={jest.fn()} streakDays={0} totalWords={0} learningWords={0} dueToday={0} />
    </IntlProvider>);
    expect(screen.queryByRole('dialog')).toBeNull();
});

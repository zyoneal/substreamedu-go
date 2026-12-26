import React from 'react';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { IntlProvider } from 'react-intl';
import TelegramBotPage from './TelegramBotPage';
import { userService } from '../../services/UserService';
import enMessages from '../../locales/en.json';

jest.mock('../../services/UserService', () => ({
    userService: {
        getCabinetInfo: jest.fn(),
    },
}));

describe('TelegramBotPage', () => {
    beforeEach(() => {
        document.body.classList.remove('pixzen');
        jest.clearAllMocks();
    });

    it('displays the Telegram Bot connect link and optional reminder command', async () => {
        (userService.getCabinetInfo as jest.Mock).mockResolvedValueOnce({
            data: {
                id: 'u-1',
                email: 'learner@example.com',
                telegramToken: 'tok-xyz-123',
            },
        });

        render(
            <IntlProvider locale="en" messages={enMessages}>
                <TelegramBotPage />
            </IntlProvider>
        );

        expect(document.body.classList.contains('pixzen')).toBe(true);

        await waitFor(() => {
            expect(
                screen.getByRole('heading', {
                    name: /Study with Telegram/i,
                })
            ).toBeInTheDocument();
        });

        const connectLink = await screen.findByRole('link', { name: /Connect to Telegram Bot/i });
        expect(connectLink).toHaveAttribute('href', 'https://t.me/substreamedu_bot?start=tok-xyz-123');
        const zone = Intl.DateTimeFormat().resolvedOptions().timeZone.replace('Europe/Kiev', 'Europe/Kyiv');
        expect(screen.getByText('/reminders 18:30 ' + zone + ' all')).toBeVisible();
        fireEvent.change(screen.getByLabelText('Time'), {target:{value:'08:15'}});
        fireEvent.change(screen.getByRole('combobox'), {target:{value:'homework'}});
        expect(screen.getByText('/reminders 08:15 ' + zone + ' homework')).toBeVisible();
        expect(screen.getByText('/reminders off')).toBeVisible();
        fireEvent.change(screen.getByLabelText('Time'), {target:{value:''}});
        expect(screen.getByRole('button',{name:'Copy command'})).toBeDisabled();
    });

    it('says that the account did not load and tries again', async () => {
        jest.spyOn(console, 'error').mockImplementation(() => {});
        (userService.getCabinetInfo as jest.Mock)
            .mockRejectedValueOnce(new Error('offline'))
            .mockResolvedValueOnce({ data: { id: 'u-1', email: 'learner@example.com', telegramToken: 'tok' } });
        render(<IntlProvider locale="en" messages={enMessages}><TelegramBotPage /></IntlProvider>);
        expect(await screen.findByRole('alert')).toHaveTextContent(/unable to load/i);
        fireEvent.click(screen.getByRole('button', { name: /try again/i }));
        expect(await screen.findByRole('link', { name: /connect to telegram bot/i })).toBeInTheDocument();
    });
});

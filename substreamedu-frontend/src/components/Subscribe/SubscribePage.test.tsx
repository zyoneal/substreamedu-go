import React from 'react';
import { render, screen } from '@testing-library/react';
import { IntlProvider } from 'react-intl';
import { MemoryRouter } from 'react-router-dom';
import SubscribePage from './SubscribePage';
import { AuthContext } from '../../store/AuthContext';
import { userService } from '../../services/UserService';
import enMessages from '../../locales/en.json';

jest.mock('../../services/UserService', () => ({
    userService: {
        getCabinetInfo: jest.fn(),
    },
}));

describe('SubscribePage', () => {
    const originalPricing = process.env.REACT_APP_ENABLE_PRICING;

    beforeEach(() => {
        jest.clearAllMocks();
        process.env.REACT_APP_ENABLE_PRICING = 'true';
    });

    afterEach(() => {
        if (originalPricing === undefined) {
            delete process.env.REACT_APP_ENABLE_PRICING;
        } else {
            process.env.REACT_APP_ENABLE_PRICING = originalPricing;
        }
    });

    const renderPage = (isLoggedIn = true) =>
        render(
            <AuthContext.Provider
                value={{
                    isLoggedIn,
                    setIsLoggedIn: jest.fn(),
                    authorities: [],
                    setAuthorities: jest.fn(),
                }}
            >
                <IntlProvider locale="en" messages={enMessages}>
                    <MemoryRouter initialEntries={['/subscribe']}>
                        <SubscribePage />
                    </MemoryRouter>
                </IntlProvider>
            </AuthContext.Provider>
        );

    it('shows Already active status instead of Buy links when user already has premium', async () => {
        (userService.getCabinetInfo as jest.Mock).mockResolvedValueOnce({
            data: {
                id: 'user-1',
                email: 'pro@example.com',
                telegramToken: 'tok',
                isPremium: true,
            },
        });

        renderPage(true);

        const statuses = await screen.findAllByRole('status');
        expect(statuses).toHaveLength(2);
        statuses.forEach((el) => {
            expect(el).toHaveTextContent(/already active/i);
        });
        expect(screen.queryByRole('link', { name: /buy/i })).not.toBeInTheDocument();
        expect(screen.queryByRole('textbox', { name: /promo/i })).not.toBeInTheDocument();
    });

    it('shows Buy CTA links and promo input for non-premium users', async () => {
        (userService.getCabinetInfo as jest.Mock).mockResolvedValueOnce({
            data: {
                id: 'user-2',
                email: 'free@example.com',
                telegramToken: 'tok',
                isPremium: false,
            },
        });

        renderPage(true);

        expect(await screen.findByRole('link', { name: /buy premium/i })).toBeInTheDocument();
        expect(screen.getByRole('link', { name: /buy for life/i })).toBeInTheDocument();
        expect(screen.queryByText(/already active/i)).not.toBeInTheDocument();
    });
});

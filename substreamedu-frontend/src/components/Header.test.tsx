import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { IntlProvider } from 'react-intl';
import { MemoryRouter } from 'react-router-dom';
import Header from './Header';
import { LanguageContext } from './LanguageContext';
import { AuthContext } from '../store/AuthContext';
import enMessages from '../locales/en.json';

// Mock lucide icons used in Header
jest.mock('lucide-react/dist/esm/icons/log-out', () => () => <span data-testid="icon-logout" />);
jest.mock('lucide-react/dist/esm/icons/menu', () => () => <span data-testid="icon-menu" />);
jest.mock('lucide-react/dist/esm/icons/x', () => () => <span data-testid="icon-x" />);

jest.mock('../services/RegionService', () => ({
    RegionService: {
        getRegion: () => Promise.resolve('UA')
    }
}));

describe('Header Component Mobile & Desktop Layout', () => {
    const renderHeader = ({
        route = '/text-paste',
        isLoggedIn = true,
        isPlayerActive = false,
        fluentLanguage = 'uk'
    } = {}) => {
        localStorage.setItem('substreamedu_onboarding_completed', 'true');
        return render(
            <AuthContext.Provider value={{
                isLoggedIn,
                setIsLoggedIn: jest.fn(),
                authorities: [],
                setAuthorities: jest.fn()
            }}>
                <LanguageContext.Provider value={{
                    learningLanguage: 'en',
                    setLearningLanguage: jest.fn(),
                    fluentLanguage,
                    setFluentLanguage: jest.fn(),
                    isPlayerActive,
                    setIsPlayerActive: jest.fn(),
                }}>
                    <IntlProvider locale="en" messages={enMessages}>
                        <MemoryRouter initialEntries={[route]}>
                            <Header />
                        </MemoryRouter>
                    </IntlProvider>
                </LanguageContext.Provider>
            </AuthContext.Provider>
        );
    };

    it('renders burger menu and language selector without logo on mobile text-paste route', () => {
        renderHeader({ route: '/text-paste', isLoggedIn: true });

        // Logo container is removed
        expect(screen.queryByRole('link', { name: /^substreamedu$/i })).not.toBeInTheDocument();

        // Burger menu button
        const menuButton = screen.getByRole('button', { name: /menu/i });
        expect(menuButton).toBeInTheDocument();
        expect(screen.getByTestId('icon-menu')).toBeInTheDocument();

        // Language selector
        expect(screen.getByRole('button', { name: /select language/i })).toBeInTheDocument();
        expect(screen.getByText('Українська')).toBeInTheDocument();
    });

    it('toggles mobile menu open and closed when clicking burger button', () => {
        renderHeader({ route: '/text-paste', isLoggedIn: true });

        const menuButton = screen.getByRole('button', { name: /menu/i });
        expect(screen.getByTestId('icon-menu')).toBeInTheDocument();

        // Click to open
        fireEvent.click(menuButton);
        expect(screen.getByTestId('icon-x')).toBeInTheDocument();

        // Click to close
        fireEvent.click(menuButton);
        expect(screen.getByTestId('icon-menu')).toBeInTheDocument();
    });

    it('renders centered LanguageSelector and hides nav menu when isPlayerActive is true', () => {
        renderHeader({ route: '/videos', isPlayerActive: true });

        // Nav menu should not be rendered
        expect(screen.queryByRole('button', { name: /menu/i })).not.toBeInTheDocument();

        // Language selector should be rendered
        expect(screen.getByRole('button', { name: /select language/i })).toBeInTheDocument();
    });

    it('renders burger menu but no language selector on /dictionary', () => {
        renderHeader({ route: '/dictionary', isLoggedIn: true });

        // Burger menu should be present
        expect(screen.getByRole('button', { name: /menu/i })).toBeInTheDocument();

        // Language selector should NOT be present on dictionary page
        expect(screen.queryByRole('button', { name: /select language/i })).not.toBeInTheDocument();
    });

    it('renders Apple mobile bottom sheet on small screen and closes on backdrop click', () => {
        const originalInnerWidth = window.innerWidth;
        window.innerWidth = 400;

        try {
            renderHeader({ route: '/text-paste', isLoggedIn: true });
            const menuButton = screen.getByRole('button', { name: /menu/i });

            // Open bottom sheet
            fireEvent.click(menuButton);

            // Bottom sheet links are present (including labeled Telegram support row)
            expect(screen.getByRole('link', { name: /songs/i })).toBeInTheDocument();
            expect(screen.getByRole('link', { name: /dictionary/i })).toBeInTheDocument();
            const supportRow = screen.getByRole('link', { name: /telegram support/i });
            expect(supportRow).toHaveAttribute('href', 'https://t.me/substreamEdu');

            // Close via backdrop click (the fixed overlay behind sheet)
            const backdrop = document.querySelector('[class*="bottomSheetBackdrop"]');
            expect(backdrop).toBeInTheDocument();
            if (backdrop) {
                fireEvent.click(backdrop);
            }

            expect(screen.getByTestId('icon-menu')).toBeInTheDocument();
        } finally {
            window.innerWidth = originalInnerWidth;
        }
    });

    it('closes mobile menu on Escape key press', () => {
        renderHeader({ route: '/text-paste', isLoggedIn: true });
        const menuButton = screen.getByRole('button', { name: /menu/i });

        fireEvent.click(menuButton);
        expect(screen.getByTestId('icon-x')).toBeInTheDocument();

        fireEvent.keyDown(window, { key: 'Escape' });
        expect(screen.getByTestId('icon-menu')).toBeInTheDocument();
    });

    it('renders navigation menu on /learning even when substreamedu_onboarding_completed is not set', () => {
        localStorage.removeItem('substreamedu_onboarding_completed');
        render(
            <AuthContext.Provider value={{
                isLoggedIn: true,
                setIsLoggedIn: jest.fn(),
                authorities: [],
                setAuthorities: jest.fn()
            }}>
                <LanguageContext.Provider value={{
                    learningLanguage: 'en',
                    setLearningLanguage: jest.fn(),
                    fluentLanguage: 'uk',
                    setFluentLanguage: jest.fn(),
                    isPlayerActive: false,
                    setIsPlayerActive: jest.fn(),
                }}>
                    <IntlProvider locale="en" messages={enMessages}>
                        <MemoryRouter initialEntries={['/learning']}>
                            <Header />
                        </MemoryRouter>
                    </IntlProvider>
                </LanguageContext.Provider>
            </AuthContext.Provider>
        );

        expect(screen.getByRole('button', { name: /menu/i })).toBeInTheDocument();
    });

    it('toggles data-scrolled hairline attribute on window scroll', () => {
        const originalScrollY = window.scrollY;
        try {
            Object.defineProperty(window, 'scrollY', { value: 0, writable: true, configurable: true });
            renderHeader({ route: '/books', isLoggedIn: true });

            const banner = screen.getByRole('banner');
            expect(banner).toHaveAttribute('data-scrolled', 'false');

            Object.defineProperty(window, 'scrollY', { value: 24, writable: true, configurable: true });
            fireEvent.scroll(window);
            expect(banner).toHaveAttribute('data-scrolled', 'true');
        } finally {
            Object.defineProperty(window, 'scrollY', { value: originalScrollY, writable: true, configurable: true });
        }
    });

    it('renders quiet icon-only Telegram support link on desktop header', () => {
        const originalInnerWidth = window.innerWidth;
        window.innerWidth = 1280;
        try {
            renderHeader({ route: '/books', isLoggedIn: true });
            const supportLink = screen.getByRole('link', { name: /telegram support/i });
            expect(supportLink).toHaveAttribute('href', 'https://t.me/substreamEdu');
            expect(supportLink).toHaveAttribute('title', 'Telegram support');
            expect(supportLink.textContent).toBe('');
            expect(supportLink.querySelector('svg')).toBeInTheDocument();
        } finally {
            window.innerWidth = originalInnerWidth;
        }
    });

    it('renders profile icon link when logged in and hides it when logged out', () => {
        const originalInnerWidth = window.innerWidth;
        window.innerWidth = 1280;
        try {
            const { unmount } = renderHeader({ route: '/books', isLoggedIn: true });
            const profileLink = screen.getByRole('link', { name: /profile/i });
            expect(profileLink).toHaveAttribute('href', '/profile');
            expect(profileLink).toHaveAttribute('title', 'Profile');
            expect(profileLink.querySelector('svg')).toBeInTheDocument();
            unmount();

            renderHeader({ route: '/books', isLoggedIn: false });
            expect(screen.queryByRole('link', { name: /profile/i })).not.toBeInTheDocument();
        } finally {
            window.innerWidth = originalInnerWidth;
        }
    });
});

import React from 'react';
import { act, cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import App from './App';
import { PageHold } from './routes/PageHold';
import useAuth from './hooks/useAuth';

jest.mock('./hooks/useAuth', () => ({
    __esModule: true,
    default: jest.fn(),
    useBackgroundImage: () => ({ loadOptimized: () => {} }),
}));
jest.mock('./routes/routes', () => () => {
    const { pathname, state } = jest.requireActual('react-router-dom').useLocation();
    return <><p>page</p><output>{pathname} {state?.returnUrl}</output></>;
});
jest.mock('./components/Header', () => () => null);
jest.mock('./services/AxiosService', () => ({ __esModule: true, default: {}, setupInterceptors: () => {} }));
jest.mock('./services/AnalyticsService', () => ({ AnalyticsService: { init: () => {} } }));
jest.mock('./locales/homeTranslations', () => ({
    ...jest.requireActual('./locales/homeTranslations'),
    resolveBrowserLocale: () => 'uk',
}));

const renderApp = (isLoading: boolean) => {
    (useAuth as jest.Mock).mockReturnValue({
        isLoggedIn: false, setIsLoggedIn: () => {}, isLoading, authorities: [], setAuthorities: () => {},
    });
    render(<MemoryRouter><App /></MemoryRouter>);
};

describe('App', () => {
    it('translates the loading screen', () => {
        renderApp(true);
        expect(screen.getByRole('status', { name: 'Завантаження' })).toBeInTheDocument();
    });

    it('replaces a saved Russian translation language for people from Ukraine unless they picked it', () => {
        const languages = jest.spyOn(navigator, 'languages', 'get').mockReturnValue(['ru-UA']);
        try {
            localStorage.setItem('fluentLanguage', 'ru');
            renderApp(false);
            expect(localStorage.getItem('fluentLanguage')).toBe('uk');
            cleanup();
            localStorage.setItem('fluentLanguage', 'ru');
            localStorage.setItem('chosenFluentLanguage', 'ru');
            renderApp(false);
            expect(localStorage.getItem('fluentLanguage')).toBe('ru');
            cleanup();
            localStorage.clear();
            languages.mockReturnValue(['ru-RU']);
            localStorage.setItem('fluentLanguage', 'ru');
            renderApp(false);
            expect(localStorage.getItem('fluentLanguage')).toBe('ru');
        } finally {
            languages.mockRestore();
            localStorage.clear();
        }
    });

    it('translates the guest limit window that opens over any page', () => {
        renderApp(false);
        expect(screen.getByText('page')).toBeInTheDocument();
        act(() => { window.dispatchEvent(new Event('substreamedu:guest_save_reached')); });
        expect(screen.getByRole('dialog')).toHaveTextContent('Увійдіть, щоб зберігати слова');
    });

    it.each(['/dashboard', '/groups/42?tab=1'])('asks a guest to sign in for %s and remembers the page', async path => {
        const errors = jest.spyOn(console, 'error').mockImplementation(() => {});
        try {
            (useAuth as jest.Mock).mockReturnValue({
                isLoggedIn: false, setIsLoggedIn: () => {}, isLoading: false, authorities: [], setAuthorities: () => {},
            });
            render(<MemoryRouter initialEntries={[path]}><PageHold><App /></PageHold></MemoryRouter>);
            expect(await screen.findByText(`/login ${path}`)).toBeInTheDocument();
            expect(errors.mock.calls.filter(([text]) => String(text).includes('Maximum update depth'))).toEqual([]);
        } finally {
            errors.mockRestore();
        }
    });
});

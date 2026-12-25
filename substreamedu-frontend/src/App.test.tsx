import React from 'react';
import { act, cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import App from './App';
import { chooseLocale } from './locales/homeTranslations';
import useAuth from './hooks/useAuth';

jest.mock('./hooks/useAuth', () => ({
    __esModule: true,
    default: jest.fn(),
    useBackgroundImage: () => ({ loadOptimized: () => {} }),
}));
jest.mock('./routes/routes', () => () => <p>page</p>);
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

    it('switches the interface language, remembers it and translates into it by default', () => {
        localStorage.clear();
        renderApp(false);
        act(() => chooseLocale('pl'));
        expect(document.documentElement.lang).toBe('pl');
        expect(localStorage.getItem('uiLocale')).toBe('pl');
        expect(localStorage.getItem('fluentLanguage')).toBe('pl');
        act(() => chooseLocale('ru'));
        expect(localStorage.getItem('fluentLanguage')).toBe('pl');
        cleanup();
        renderApp(false);
        expect(document.documentElement.lang).toBe('ru');
        localStorage.clear();
    });

    it('translates the guest limit window that opens over any page', () => {
        renderApp(false);
        expect(screen.getByText('page')).toBeInTheDocument();
        act(() => { window.dispatchEvent(new Event('substreamedu:guest_save_reached')); });
        expect(screen.getByRole('dialog')).toHaveTextContent('Увійдіть, щоб зберігати слова');
    });
});

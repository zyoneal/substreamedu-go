import React from 'react';
import { act, render, screen, fireEvent, waitFor } from '@testing-library/react';
import { IntlProvider } from 'react-intl';
import { MemoryRouter } from 'react-router-dom';
import ProfilePage from './ProfilePage';
import { AuthContext } from '../../store/AuthContext';
import { LanguageContext } from '../LanguageContext';
import { userService } from '../../services/UserService';
import { AuthService } from '../../services/AuthService';
import { axiosService } from '../../services/AxiosService';
import { DictionaryService } from '../../services/DictionaryService';
import * as avatarUtils from './avatarUtils';
import enMessages from '../../locales/en.json';

jest.mock('../../services/UserService', () => ({
    userService: {
        getCabinetInfo: jest.fn(),
        updateProfile: jest.fn(),
    },
}));

jest.mock('../../services/DictionaryService', () => ({
    DictionaryService: {
        fetchDashboardStats: jest.fn(),
    },
}));

jest.mock('../../services/RegionService', () => ({
    RegionService: {
        getRegion: () => Promise.resolve('UA'),
    },
}));

jest.mock('../../services/AuthService', () => ({
    AuthService: {
        logout: jest.fn(),
    },
}));

jest.mock('../../services/AxiosService', () => ({
    axiosService: {
        post: jest.fn(),
    },
}));

const mockNavigate = jest.fn();
jest.mock('react-router-dom', () => ({
    ...jest.requireActual('react-router-dom'),
    useNavigate: () => mockNavigate,
}));

describe('ProfilePage', () => {
    const mockSetIsLoggedIn = jest.fn();
    const mockSetFluentLanguage = jest.fn();

    beforeEach(() => {
        jest.clearAllMocks();
    });

    afterEach(() => {
        delete process.env.REACT_APP_ENFORCE_USAGE_LIMITS;
    });

    const renderPage = (fluentLanguage = 'uk') =>
        render(
            <AuthContext.Provider
                value={{
                    isLoggedIn: true,
                    setIsLoggedIn: mockSetIsLoggedIn,
                    authorities: [],
                    setAuthorities: jest.fn(),
                }}
            >
                <LanguageContext.Provider
                    value={{
                        learningLanguage: 'en',
                        setLearningLanguage: jest.fn(),
                        fluentLanguage,
                        setFluentLanguage: mockSetFluentLanguage,
                        isPlayerActive: false,
                        setIsPlayerActive: jest.fn(),
                    }}
                >
                    <IntlProvider locale="en" messages={enMessages}>
                        <MemoryRouter initialEntries={['/profile']}>
                            <ProfilePage />
                        </MemoryRouter>
                    </IntlProvider>
                </LanguageContext.Provider>
            </AuthContext.Provider>
        );

    it('promises no limits and sells nothing during the open beta', async () => {
        (userService.getCabinetInfo as jest.Mock).mockResolvedValueOnce({
            data: { id: 'user-1', email: 'learner@example.com', isPremium: false, translationCount: 142, savedWordsCount: 68 },
        });

        renderPage();

        expect(await screen.findByText('Open beta')).toBeInTheDocument();
        expect(screen.getByText('142')).toBeInTheDocument();
        expect(screen.queryByText(/\/ 100|\/ 50|100 translations/)).not.toBeInTheDocument();
        expect(screen.queryByRole('link', { name: /upgrade to premium/i })).not.toBeInTheDocument();
    });

    it('renders free user account info, usage limits, promo form, and Telegram bot link', async () => {
        process.env.REACT_APP_ENFORCE_USAGE_LIMITS = 'true';
        (userService.getCabinetInfo as jest.Mock).mockResolvedValueOnce({
            data: {
                id: 'user-1',
                email: 'learner@example.com',
                telegramToken: 'tg-token-123',
                isPremium: false,
                translationCount: 42,
                savedWordsCount: 18,
            },
        });

        renderPage();

        expect(await screen.findByText('Free plan')).toBeInTheDocument();
        expect(screen.getAllByText('learner@example.com').length).toBeGreaterThanOrEqual(1);
        expect(screen.getByText('42 / 100')).toBeInTheDocument();
        expect(screen.getByText('18 / 50')).toBeInTheDocument();
        expect(screen.getByRole('link', { name: /upgrade to premium/i })).toHaveAttribute('href', '/subscribe');
        expect(screen.getByRole('textbox', { name: /promo code/i })).toBeInTheDocument();

        const botLink = screen.getByRole('link', { name: /connect bot/i });
        expect(botLink).toHaveAttribute('href', 'https://t.me/substreamedu_bot?start=tg-token-123');
    });

    it('renders premium badge and real dictionary word count for premium users', async () => {
        (userService.getCabinetInfo as jest.Mock).mockResolvedValueOnce({
            data: {
                id: 'user-2',
                email: 'pro@example.com',
                telegramToken: 'tg-token-456',
                isPremium: true,
                translationCount: 250,
                savedWordsCount: 95,
            },
        });
        (DictionaryService.fetchDashboardStats as jest.Mock).mockResolvedValueOnce({
            totalWords: 9037,
        });

        renderPage();

        expect(await screen.findByText('Premium')).toBeInTheDocument();
        expect(screen.getByText('250')).toBeInTheDocument();
        expect(screen.getByText('9,037')).toBeInTheDocument();
        expect(screen.queryByRole('textbox', { name: /promo code/i })).not.toBeInTheDocument();
        expect(screen.getByText(/all premium features are unlocked/i)).toBeInTheDocument();
    });

    it('submits promo code and shows error message on invalid code', async () => {
        (userService.getCabinetInfo as jest.Mock).mockResolvedValueOnce({
            data: {
                id: 'user-1',
                email: 'learner@example.com',
                telegramToken: 'tg-token-123',
                isPremium: false,
                translationCount: 10,
                savedWordsCount: 5,
            },
        });
        (axiosService.post as jest.Mock).mockRejectedValueOnce({
            response: { data: { message: 'Invalid promo code' } },
        });

        renderPage();

        const input = await screen.findByRole('textbox', { name: /promo code/i });
        fireEvent.change(input, { target: { value: 'BADCODE' } });
        fireEvent.click(screen.getByRole('button', { name: /apply/i }));

        expect(await screen.findByText('Invalid promo code')).toBeInTheDocument();
    });

    it('shows error state and retries fetching profile', async () => {
        (userService.getCabinetInfo as jest.Mock)
            .mockRejectedValueOnce(new Error('Network error'))
            .mockResolvedValueOnce({
                data: {
                    id: 'user-1',
                    email: 'retry@example.com',
                    telegramToken: '',
                    isPremium: false,
                    translationCount: 0,
                    savedWordsCount: 0,
                },
            });

        renderPage();

        expect(await screen.findByText(/could not load account/i)).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: /try again/i }));

        expect(await screen.findByText('Open beta')).toBeInTheDocument();
        expect(userService.getCabinetInfo).toHaveBeenCalledTimes(2);
    });

    it('logs out when clicking Log out button', async () => {
        (userService.getCabinetInfo as jest.Mock).mockResolvedValueOnce({
            data: {
                id: 'user-1',
                email: 'learner@example.com',
                telegramToken: 'tg-token-123',
                isPremium: false,
                translationCount: 0,
                savedWordsCount: 0,
            },
        });

        renderPage();
        await screen.findByText('Open beta');

        fireEvent.click(screen.getByRole('button', { name: /log out/i }));

        await waitFor(() => {
            expect(AuthService.logout).toHaveBeenCalledTimes(1);
            expect(mockSetIsLoggedIn).toHaveBeenCalledWith(false);
            expect(mockNavigate).toHaveBeenCalledWith('/login');
        });
    });

    it('renders display name and avatar, and updates profile on the bench itself', async () => {
        (userService.getCabinetInfo as jest.Mock).mockResolvedValueOnce({
            data: {
                id: 'user-3',
                email: 'learner@example.com',
                displayName: 'Old Name',
                avatarUrl: 'https://example.com/avatar.png',
                telegramToken: 'tg-token-789',
                isPremium: true,
                translationCount: 10,
                savedWordsCount: 5,
            },
        });
        (DictionaryService.fetchDashboardStats as jest.Mock).mockResolvedValueOnce({
            totalWords: 5,
        });
        (userService.updateProfile as jest.Mock).mockResolvedValueOnce({
            data: {
                id: 'user-3',
                email: 'learner@example.com',
                displayName: 'Viktor',
                avatarUrl: undefined,
                telegramToken: 'tg-token-789',
                isPremium: true,
                translationCount: 10,
                savedWordsCount: 5,
            },
        });

        renderPage();

        expect(await screen.findByText('Old Name')).toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: /edit profile$/i }));

        const nameInput = await screen.findByLabelText(/display name/i);
        expect(nameInput).toHaveValue('Old Name');

        fireEvent.change(nameInput, { target: { value: 'Viktor' } });
        // Written on the bench before it is saved.
        expect(screen.getByText('Viktor')).toBeInTheDocument();
        expect(screen.queryByText('Old Name')).not.toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: /remove/i }));
        fireEvent.click(screen.getByRole('button', { name: /save changes/i }));

        await waitFor(() => {
            expect(userService.updateProfile).toHaveBeenCalledWith({
                displayName: 'Viktor',
                avatarUrl: '',
            });
        });

        expect(await screen.findByText('Viktor')).toBeInTheDocument();
        expect(await screen.findByRole('button', { name: /edit profile$/i })).toHaveFocus();
    });

    it('forgets what was typed when the form is closed with Escape', async () => {
        (userService.getCabinetInfo as jest.Mock).mockResolvedValueOnce({
            data: { id: 'user-4', email: 'learner@example.com', displayName: 'Old Name', isPremium: false },
        });
        renderPage();
        fireEvent.click(await screen.findByRole('button', { name: /edit profile$/i }));
        const nameInput = screen.getByLabelText(/display name/i);
        fireEvent.change(nameInput, { target: { value: 'New Name' } });
        fireEvent.keyDown(nameInput, { key: 'Escape' });

        expect(screen.getByText('Old Name')).toBeInTheDocument();
        expect(screen.queryByText('New Name')).not.toBeInTheDocument();
        expect(userService.updateProfile).not.toHaveBeenCalled();
    });

    it('stays closed when a photo is ready after the form was cancelled', async () => {
        let ready!: (photo: string) => void;
        const prepare = jest.spyOn(avatarUtils, 'processAvatarFile').mockReturnValue(new Promise(resolve => { ready = resolve; }));
        (userService.getCabinetInfo as jest.Mock).mockResolvedValueOnce({
            data: { id: 'user-5', email: 'learner@example.com', displayName: 'Old Name', isPremium: false },
        });
        renderPage();
        fireEvent.click(await screen.findByRole('button', { name: /edit profile$/i }));
        fireEvent.change(screen.getByLabelText(/photo file/i), { target: { files: [new File(['x'], 'me.png', { type: 'image/png' })] } });
        fireEvent.click(screen.getByRole('button', { name: /cancel/i }));
        await act(async () => { ready('data:image/png;base64,x'); });

        expect(screen.queryByLabelText(/display name/i)).not.toBeInTheDocument();
        prepare.mockRestore();
    });
});

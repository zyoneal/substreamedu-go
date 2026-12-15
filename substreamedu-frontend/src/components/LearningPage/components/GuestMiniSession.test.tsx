import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import LearningPage from '../LearningPage';
import { AuthContext } from '../../../store/AuthContext';
import { GuestLimitService } from '../../../services/GuestLimitService';
import { DictionaryService } from '../../../services/DictionaryService';
import { buildGuestMiniDeck } from '../utils/guestMiniSession';

jest.mock('../Flashcards', () => ({
    __esModule: true,
    default: () => <div data-testid="authenticated-flashcards">Authenticated Flashcards</div>,
}));

jest.mock('../ActivePractice', () => ({
    ActivePractice: () => <div data-testid="active-practice">Active Practice</div>,
}));

jest.mock('../../HomePage/pixzen/usePixzenTheme', () => ({
    usePixzenTheme: () => undefined,
}));

jest.mock('../../../services/DictionaryService', () => ({
    DictionaryService: {
        refreshSRSSession: jest.fn(),
        fetchSRSToday: jest.fn(),
    },
}));

const renderLearningPage = (isLoggedIn: boolean) =>
    render(
        <MemoryRouter initialEntries={['/review-demo']}>
            <AuthContext.Provider value={{ isLoggedIn, setIsLoggedIn: jest.fn(), authorities: [], setAuthorities: jest.fn() }}>
                <LearningPage />
            </AuthContext.Provider>
        </MemoryRouter>,
    );

describe('P0-07 Guest local mini-session', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        localStorage.clear();
        sessionStorage.clear();
    });

    it('deduplicates guest highlighted phrase against curated examples case-insensitively', () => {
        const deck = buildGuestMiniDeck({
            resourceName: 'yt:hsUkTQ1YTOQ',
            highlightedText: '  Resilient  ',
            context: 'An idea is like a resilient parasite.',
            translation: 'устойчивый',
            videoUrl: 'https://www.youtube.com/watch?v=hsUkTQ1YTOQ',
            timecode: 16,
            returnUrl: '/demo',
        });

        expect(deck[0].isFromGuestSelection).toBe(true);
        expect(deck[0].word).toBe('Resilient');
        const matches = deck.filter((c) => c.word.toLowerCase() === 'resilient');
        expect(matches).toHaveLength(1);
    });

    it('lets a guest complete a local mini-session from a highlighted video phrase with zero account-queue API calls', () => {
        GuestLimitService.setPendingSaveWord({
            resourceName: 'yt:hsUkTQ1YTOQ',
            highlightedText: 'subconscious',
            context: 'We need to go deeper into the subconscious mind.',
            translation: 'подсознание',
            videoUrl: 'https://www.youtube.com/watch?v=hsUkTQ1YTOQ',
            timecode: 12,
            returnUrl: '/demo',
        });

        renderLearningPage(false);

        // Zero calls to authenticated account SRS endpoints
        expect(DictionaryService.refreshSRSSession).not.toHaveBeenCalled();
        expect(DictionaryService.fetchSRSToday).not.toHaveBeenCalled();

        // Explicit temporary local storage notice + guest's highlighted phrase first
        expect(screen.getByRole('status')).toHaveTextContent(/Temporary guest session/i);
        expect(screen.getByRole('heading', { name: 'subconscious' })).toBeInTheDocument();

        // Reveal and rate "I remember" -> prompts to save progress after first recall
        fireEvent.click(screen.getByRole('button', { name: /Reveal Answer/i }));
        expect(screen.getByText('подсознание')).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: /I remember/i }));

        expect(screen.getByRole('region', { name: /Save guest progress/i })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /Save progress to account/i })).toBeInTheDocument();

        // Clicking save preserves the original highlighted video phrase without overwriting it
        fireEvent.click(screen.getByRole('button', { name: /Save progress to account/i }));
        const staged = GuestLimitService.getPendingSaveWord();
        expect(staged?.highlightedText).toBe('subconscious');
        expect(staged?.timecode).toBe(12);
    });

    it('stages the first recalled demo card when guest started without a video draft', () => {
        renderLearningPage(false);

        expect(screen.getByRole('heading', { name: 'call it a day' })).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: /Reveal Answer/i }));
        fireEvent.click(screen.getByRole('button', { name: /I remember/i }));

        fireEvent.click(screen.getByRole('button', { name: /Save progress to account/i }));
        const staged = GuestLimitService.getPendingSaveWord();
        expect(staged?.highlightedText).toBe('call it a day');
        expect(staged?.resourceName).toBe('Curated Demo Scene');
    });

    it('preserves the normal Flashcards session for authenticated users', () => {
        renderLearningPage(true);

        expect(screen.getByTestId('authenticated-flashcards')).toBeInTheDocument();
        expect(screen.queryByText(/Temporary guest session/i)).not.toBeInTheDocument();
    });
});

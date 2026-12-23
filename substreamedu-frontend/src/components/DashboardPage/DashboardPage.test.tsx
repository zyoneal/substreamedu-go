import React from 'react';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { IntlProvider } from 'react-intl';
import { GroupService } from '../../services/GroupService';
import { BookStorage } from '../BooksPage/services/bookStorage';
import DashboardPage from './DashboardPage';
import { WelcomeModal } from './components/WelcomeModal';
import { DictionaryService } from '../../services/DictionaryService';
import { useRecentVideos } from '../../hooks/useRecentVideos';
import { getLocaleMessages } from '../../locales/homeTranslations';
import enMessages from '../../locales/en.json';

jest.mock('../../services/GroupService', () => ({ GroupService: { listMyAssignments: jest.fn() } }));
jest.mock('../BooksPage/services/bookStorage', () => ({ BookStorage: { getAllProgress: jest.fn() } }));

jest.mock('../../services/DictionaryService', () => ({
    DictionaryService: {
        fetchDashboardStats: jest.fn(),
        fetchQuickRecall: jest.fn(),
    },
}));

jest.mock('../../hooks/useRecentVideos', () => ({
    useRecentVideos: jest.fn(() => [[], jest.fn(), jest.fn()]),
}));

jest.mock('./components/StreakShareModal', () => ({
    StreakShareModal: ({ isOpen }: { isOpen: boolean }) => (
        isOpen ? <div data-testid="streak-share-modal">Streak Modal Open</div> : null
    ),
    VectorFlameIcon: () => <span data-testid="flame-icon" />,
}));

describe('DashboardPage Bento Studio Redesign', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        localStorage.clear();
        jest.mocked(GroupService.listMyAssignments).mockResolvedValue([]);
        jest.mocked(BookStorage.getAllProgress).mockResolvedValue({});
        (useRecentVideos as jest.Mock).mockReturnValue([[], jest.fn(), jest.fn()]);
    });

    it('renders active user telemetry, SRS deck counter, vault stats, and all 6 learning studio cards', async () => {
        (DictionaryService.fetchDashboardStats as jest.Mock).mockResolvedValueOnce({
            totalWords: 248,
            newWords: 12,
            learningWords: 42,
            dueToday: 18,
            sessionCards: 24,
            sessionDueCards: 18,
            sessionNewCards: 6,
            sessionNewWords: 3,
            streakDays: 5,
            reviewedToday: true,
            weekDays: [true, true, true, true, true, false, false],
            upcomingDue: [18, 6, 4, 9, 2, 0, 5],
        });

        render(
            <IntlProvider locale="en" messages={enMessages}>
                <MemoryRouter>
                    <DashboardPage />
                </MemoryRouter>
            </IntlProvider>
        );

        await waitFor(() => {
            expect(screen.getByText('248')).toBeInTheDocument();
        });

        expect(document.body.classList.contains('pixzen')).toBe(true);
        expect(document.querySelector('.pixzenGrain')).toBeInTheDocument();
        expect(screen.getByRole('link', { name: 'Review 24 cards' })).toHaveAttribute('href', '/learning');
        expect(document.querySelectorAll('a[href="/learning"]')).toHaveLength(1);
        expect(screen.queryByText(/cards today|18 to review|6 new|start review/i)).toBeNull();
        expect(screen.getByText('44 total')).toBeInTheDocument();
        expect(screen.getByRole('img', { name: /7-day FSRS review forecast/i })).toBeInTheDocument();
        expect(screen.getByText(/Video-based learning/i)).toBeInTheDocument();
        expect(screen.getByText(/Learning with songs/i)).toBeInTheDocument();
        expect(screen.getByText(/Learning with books/i)).toBeInTheDocument();
        expect(screen.getByText(/Learning with texts/i)).toBeInTheDocument();
        expect(screen.getByText(/Learning with subtitles/i)).toBeInTheDocument();
        expect(screen.getByText(/Groups and classes/i)).toBeInTheDocument();
        expect(screen.getByText(/Telegram bot practice/i)).toBeInTheDocument();
    });

    it('links Hero Video card directly to /videos?videoUrl=... when a recent video exists', async () => {
        (useRecentVideos as jest.Mock).mockReturnValue([
            [
                {
                    id: 'vid-1',
                    name: 'Conan Needs a Friend Interview',
                    date: '2026-11-01',
                    videoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
                },
            ],
            jest.fn(),
            jest.fn(),
        ]);

        (DictionaryService.fetchDashboardStats as jest.Mock).mockResolvedValueOnce({
            totalWords: 50,
            newWords: 2,
            learningWords: 10,
            dueToday: 5,
            streakDays: 3,
            reviewedToday: true,
        });

        render(
            <IntlProvider locale="en" messages={enMessages}>
                <MemoryRouter>
                    <DashboardPage />
                </MemoryRouter>
            </IntlProvider>
        );

        await waitFor(() => {
            expect(screen.getByText('50')).toBeInTheDocument();
        });

        expect(screen.getAllByText('Conan Needs a Friend Interview')).toHaveLength(2);

        const resumeHeading = screen.getByText(/Resume Watching/i);
        const heroLink = resumeHeading.closest('a');
        expect(heroLink).toHaveAttribute(
            'href',
            `/videos?videoUrl=${encodeURIComponent('https://www.youtube.com/watch?v=dQw4w9WgXcQ')}`
        );
    });

    it('opens StreakShareModal via keyboard Enter on streak card for active users', async () => {
        (DictionaryService.fetchDashboardStats as jest.Mock).mockResolvedValueOnce({
            totalWords: 120,
            newWords: 5,
            learningWords: 30,
            dueToday: 10,
            streakDays: 7,
            reviewedToday: true,
        });

        render(
            <IntlProvider locale="en" messages={enMessages}>
                <MemoryRouter>
                    <DashboardPage />
                </MemoryRouter>
            </IntlProvider>
        );

        await waitFor(() => {
            expect(screen.getByText('120')).toBeInTheDocument();
        });

        const streakCard = screen.getByRole('button', { name: /Share streak/i });
        fireEvent.keyDown(streakCard, { key: 'Enter' });

        expect(screen.getByTestId('streak-share-modal')).toBeInTheDocument();
    });

    it('renders accessible WelcomeModal with role="dialog" and closes on Escape key', () => {
        const handleClose = jest.fn();

        render(
            <IntlProvider locale="en" messages={enMessages}>
                <MemoryRouter>
                    <WelcomeModal isOpen={true} onClose={handleClose} />
                </MemoryRouter>
            </IntlProvider>
        );

        const dialog = screen.getByRole('dialog');
        expect(dialog).toHaveAttribute('aria-modal', 'true');

        fireEvent.keyDown(window, { key: 'Escape' });
        expect(handleClose).toHaveBeenCalledTimes(1);
    });

    it('renders caught-up state when sessionCards is 0 even if reviewedToday is false', async () => {
        (DictionaryService.fetchDashboardStats as jest.Mock).mockResolvedValueOnce({
            totalWords: 1,
            newWords: 0,
            learningWords: 1,
            dueToday: 0,
            sessionCards: 0,
            sessionDueCards: 0,
            sessionNewCards: 0,
            sessionNewWords: 0,
            streakDays: 1,
            reviewedToday: false,
            weekDays: [true, false, false, false, false, false, false],
        });

        render(
            <IntlProvider locale="en" messages={enMessages}>
                <MemoryRouter>
                    <DashboardPage />
                </MemoryRouter>
            </IntlProvider>
        );

        expect(await screen.findByText('No cards due')).toBeInTheDocument();
        expect(document.querySelector('a[href="/learning"]')).toBeNull();
        expect(screen.queryByText(/Daily goal completed|Practice More/i)).toBeNull();
    });

    it.each([0, 7])('shows one Ukrainian review action with 50 cards and %i due tomorrow', async tomorrow => {
        (DictionaryService.fetchDashboardStats as jest.Mock).mockResolvedValueOnce({
            totalWords: 110, learningWords: 12, newWords: 4, streakDays: 5,
            dueToday: 50, sessionCards: 50, sessionDueCards: 50, upcomingDue: [50, tomorrow, 0, 0, 0, 0, 0],
        });
        render(<IntlProvider locale="uk" messages={getLocaleMessages('uk')}><MemoryRouter>
            <DashboardPage />
        </MemoryRouter></IntlProvider>);
        expect(await screen.findByRole('link', { name: 'Повторити 50 карток' })).toHaveAttribute('href', '/learning');
        expect(document.querySelectorAll('a[href="/learning"]')).toHaveLength(1);
        expect(screen.queryByText(/cards today|to review|day streak|start review/i)).toBeNull();
        expect(screen.getByRole('button', { name: 'Поділитися серією' })).toBeInTheDocument();
        expect(screen.getByText('Словник')).toBeInTheDocument();
        const chart = screen.queryByRole('img', { name: /Прогноз повторень/ });
        if (tomorrow) {
            expect(chart).toHaveTextContent('Усього 57');
            expect(screen.queryByText('50')).toBeNull();
            expect(chart?.closest('a')).toBeNull();
        } else {
            expect(chart).toBeNull();
        }
    });
});

describe('Daily plan', () => {
    function show(totalWords = 8, sessionCards = 2) {
        (DictionaryService.fetchDashboardStats as jest.Mock).mockResolvedValueOnce({
            totalWords, sessionCards, newWords: 0, learningWords: 0, streakDays: 0, dueToday: sessionCards,
        });
        render(<IntlProvider locale="en" messages={enMessages}><MemoryRouter><DashboardPage /></MemoryRouter></IntlProvider>);
    }

    beforeEach(() => {
        jest.clearAllMocks();
        localStorage.clear();
        localStorage.setItem('hasSeenOnboardingModal', 'true');
        (useRecentVideos as jest.Mock).mockReturnValue([[]]);
        jest.mocked(GroupService.listMyAssignments).mockResolvedValue([]);
        jest.mocked(BookStorage.getAllProgress).mockResolvedValue({});
    });

    it.each([0, 9035])('shows a streak prompt with %i saved words', async (words) => {
        show(words);
        expect(await screen.findByText('Start a streak today')).toBeInTheDocument();
        expect(screen.queryByText('day streak')).toBeNull();
        expect(!!screen.queryByRole('button', { name: 'Share progress' })).toBe(words > 0);
    });

    it('keeps the queue and video timestamp without fetching or linking unfinished books', async () => {
        (useRecentVideos as jest.Mock).mockReturnValue([[{ videoUrl: 'https://youtu.be/abcdefghi12', currentTime: 82.9, name: 'Talk' }]]);
        (BookStorage.getAllProgress as jest.Mock).mockResolvedValueOnce({
            a: { bookId: 'a', lastReadAt: 12, isCompleted: false },
            b: { bookId: 'b', lastReadAt: 20, isCompleted: true },
        });
        show();
        expect(await screen.findByRole('link', { name: /review 2 cards/i })).toHaveAttribute('href', '/learning');
        expect(screen.getByRole('link', { name: /continue video/i })).toHaveAttribute('href', '/videos?videoUrl=https%3A%2F%2Fyoutu.be%2Fabcdefghi12&t=82');
        expect(screen.getByText(/Continue video · 1:22/)).toBeInTheDocument();
        expect(BookStorage.getAllProgress).not.toHaveBeenCalled();
        expect(document.querySelector('a[href^="/books/"]')).toBeNull();
    });

    it('shows overdue and nearest remaining homework, excluding completed and undated when dated work exists', async () => {
        const task = (title: string, delta?: number) => ({
            id: title, shareToken: 'token', title, dueAt: delta ? new Date(Date.now() + delta).toISOString() : undefined,
        });
        (GroupService.listMyAssignments as jest.Mock).mockResolvedValueOnce([
            task('Undated'), task('Later', 3600000), task('Late', -60000),
            { ...task('Submitted', 10000), myAttempt: { status: 'completed' } }, task('Next', 120000),
        ]);
        show(10, 0);
        expect(await screen.findByRole('link', { name: /overdue.*Late/i })).toHaveAttribute('href', '/lesson/token?assignmentId=Late');
        expect(screen.getByRole('link', { name: /Next/ })).toHaveAttribute('href', '/lesson/token?assignmentId=Next');
        expect(screen.queryByText(/Submitted|Undated|Later/)).toBeNull();
        expect(screen.getByText('No cards due')).toBeInTheDocument();
    });

    it('gives a beginner an offline example without staging a dictionary save', async () => {
        show(0, 0);
        fireEvent.click(await screen.findByRole('button', { name: /one phrase/i }));
        expect(await screen.findByText('call it a day')).toBeInTheDocument();
        expect(DictionaryService.fetchQuickRecall).not.toHaveBeenCalled();
        expect(localStorage.getItem('substreamedu_pending_save_word')).toBeNull();
    });

    it('allows a single short exercise and hides the meaning until reveal', async () => {
        jest.mocked(DictionaryService.fetchQuickRecall).mockResolvedValueOnce({ word: 'notice', answer: 'to observe' });
        show();
        expect(DictionaryService.fetchQuickRecall).not.toHaveBeenCalled();
        fireEvent.click(await screen.findByRole('button', { name: /one phrase/i }));
        expect(await screen.findByText('notice')).toBeInTheDocument();
        expect(screen.queryByText('to observe')).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: /show meaning/i }));
        expect(screen.getByText('to observe')).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: /done/i }));
        expect(screen.getByText('Exercise complete')).toBeInTheDocument();
        expect(DictionaryService.fetchQuickRecall).toHaveBeenCalledTimes(1);
    });

    it('keeps undated homework available without inventing a deadline', async () => {
        (GroupService.listMyAssignments as jest.Mock).mockResolvedValueOnce([
            { shareToken: 'study', id: 'class-2', title: 'Reading', dueAt: 'unknown' },
        ]);
        show();
        const link = await screen.findByRole('link', { name: /Assignment.*Reading/i });
        expect(link).toHaveAttribute('href', '/lesson/study?assignmentId=class-2');
        expect(link.querySelector('time')).toBeNull();
    });

    it('prevents double requests and lets the learner retry a failed recall', async () => {
        let reject!: (error: Error) => void;
        jest.mocked(DictionaryService.fetchQuickRecall)
            .mockReturnValueOnce(new Promise((_, fail) => { reject = fail; }))
            .mockResolvedValueOnce({ word: 'notice', answer: 'to observe' });
        show();
        const start = await screen.findByRole('button', { name: /one phrase/i });
        fireEvent.click(start);
        fireEvent.click(start);
        expect(start).toBeDisabled();
        expect(DictionaryService.fetchQuickRecall).toHaveBeenCalledTimes(1);
        reject(new Error('offline'));
        fireEvent.click(await screen.findByRole('button', { name: 'Retry' }));
        expect(await screen.findByText('notice')).toBeInTheDocument();
    });

    it('does not show beginner onboarding or a fake empty queue after a failed load', async () => {
        localStorage.clear();
        jest.mocked(DictionaryService.fetchDashboardStats).mockRejectedValueOnce(new Error('offline'));
        render(<IntlProvider locale="en" messages={enMessages}><MemoryRouter><DashboardPage /></MemoryRouter></IntlProvider>);
        expect(await screen.findByText('Review queue unavailable')).toBeInTheDocument();
        expect(screen.queryByRole('dialog')).toBeNull();
        expect(screen.queryByText('No cards due')).toBeNull();
    });
});

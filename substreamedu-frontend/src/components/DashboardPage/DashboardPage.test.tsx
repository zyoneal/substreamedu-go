import React from 'react';
import { act, render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { IntlProvider } from 'react-intl';
import { GroupService } from '../../services/GroupService';
import { BookStorage } from '../BooksPage/services/bookStorage';
import DashboardPage from './DashboardPage';
import { WelcomeModal } from './components/WelcomeModal';
import { DictionaryService } from '../../services/DictionaryService';
import { useRecentVideos } from '../../hooks/useRecentVideos';
import { getLocaleMessages } from '../../locales/homeTranslations';
import { DEFAULT_SRS_FILTERS, getFilterKey, sessionKey } from '../LearningPage/hooks/savedSession';
import enMessages from '../../locales/en.json';

jest.mock('../../services/GroupService', () => ({ GroupService: { listMyAssignments: jest.fn() } }));
jest.mock('../BooksPage/services/bookStorage', () => ({ BookStorage: { getAllProgress: jest.fn() } }));

jest.mock('../../services/DictionaryService', () => ({
    DictionaryService: {
        fetchDashboardStats: jest.fn(),
        fetchRecallPhrases: jest.fn(),
        fetchSRSToday: jest.fn(),
        fetchReviewRepeat: jest.fn(),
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

beforeEach(() => {
    HTMLCanvasElement.prototype.getContext = jest.fn().mockReturnValue(null); // The page shows plain text instead of the sculpture.
    jest.mocked(DictionaryService.fetchRecallPhrases).mockResolvedValue({ phrases: [], nextCursor: null });
});

describe('DashboardPage', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        localStorage.clear();
        jest.mocked(GroupService.listMyAssignments).mockResolvedValue([]);
        jest.mocked(BookStorage.getAllProgress).mockResolvedValue({});
        (useRecentVideos as jest.Mock).mockReturnValue([[], jest.fn(), jest.fn()]);
    });

    it('shows a break and separates recall results while waiting on a short step', async () => {
        const empty = { correct: 0, attempts: 0 };
        (DictionaryService.fetchDashboardStats as jest.Mock).mockResolvedValueOnce({
            totalWords: 10, newWords: 0, learningWords: 5, dueToday: 0, sessionCards: 0, streakDays: 2,
            nextLearningDue: new Date(Date.now() + 600000).toISOString(),
            recognition: { started: 10, mastered: 5, day7: { correct: 3, attempts: 4 }, day30: empty },
            production: { started: 6, mastered: 2, day7: empty, day30: empty },
        });
        render(<IntlProvider locale="en" messages={enMessages}><MemoryRouter><DashboardPage /></MemoryRouter></IntlProvider>);
        expect(await screen.findByRole('heading', { name: 'Time for a break' })).toBeVisible();
        expect(screen.getByText(/Next review at/)).toBeVisible();
        expect(screen.getByRole('row', { name: /Know the meaning/ })).toHaveTextContent('3 / 4');
        expect(screen.getByRole('row', { name: /Recall the word/ })).toHaveTextContent('2 / 6');
        expect(screen.getAllByText('—')).toHaveLength(3);
    });

    it('shows the plan, the dictionary numbers, the forecast and every material', async () => {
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
        expect(document.documentElement.dataset.todayScene).toBeDefined();
        expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Review 24 cards');
        expect(screen.getByRole('link', { name: 'Start Review 24 cards' })).toHaveAttribute('href', '/learning');
        expect(document.querySelectorAll('a[href="/learning"]')).toHaveLength(1);
        expect(screen.getByText('18 to review · 6 new')).toBeVisible();
        expect(screen.getByRole('link', { name: 'Materials' })).toHaveAttribute('href', '#materials');
        expect(document.getElementById('materials')).toHaveAttribute('aria-labelledby', 'materials-title');
        expect(document.querySelectorAll('li[aria-current="date"]')).toHaveLength(1);
        expect(screen.getAllByRole('listitem', { name: /reviewed/i })).toHaveLength(5);
        expect(screen.getByText('44 in total')).toBeVisible();
        expect(screen.getByRole('img', { name: /7-day FSRS review forecast/i })).toBeInTheDocument();
        [['Movies', '/videos?tab=upload'], ['Videos', '/videos'], ['Songs', '/songs'], ['Books', '/books'], ['Texts', '/text-paste'], ['Subtitles', '/subtitles']]
            .forEach(([name, path]) => expect(screen.getByRole('link', { name })).toHaveAttribute('href', path));
        expect(screen.getByText(/Groups and classes/i).closest('a')).toHaveAttribute('href', '/groups');
        expect(screen.getByText(/Telegram bot practice/i).closest('a')).toHaveAttribute('href', '/telegramBot');
    });

    it('offers the recent video once, next to the review', async () => {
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

        expect(screen.getAllByText('Conan Needs a Friend Interview')).toHaveLength(1);

        expect(screen.getByRole('link', { name: /Continue video/ })).toHaveAttribute(
            'href',
            `/videos?videoUrl=${encodeURIComponent('https://www.youtube.com/watch?v=dQw4w9WgXcQ')}`
        );
    });

    it('opens the share dialog from the streak', async () => {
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

        fireEvent.click(screen.getByRole('button', { name: /Share streak/i }));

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
        expect(await screen.findByRole('link', { name: 'Почати Повторити 50 карток' })).toHaveAttribute('href', '/learning');
        expect(document.querySelectorAll('a[href="/learning"]')).toHaveLength(1);
        expect(screen.queryByText(/cards today|to review|day streak|start review/i)).toBeNull();
        expect(screen.getByRole('button', { name: 'Поділитися серією' })).toBeInTheDocument();
        expect(screen.getByText('Словник')).toBeInTheDocument();
        const chart = screen.queryByRole('img', { name: /Прогноз повторень/ });
        if (tomorrow) {
            expect(chart?.getAttribute('aria-label')).toMatch(/ 50, .* 7, /);
        } else {
            expect(chart).toBeNull();
        }
    });
});

describe('Daily plan', () => {
    function show(totalWords = 8, sessionCards = 2, messages = enMessages) {
        (DictionaryService.fetchDashboardStats as jest.Mock).mockResolvedValueOnce({
            totalWords, sessionCards, newWords: 0, learningWords: 0, streakDays: 0, dueToday: sessionCards,
        });
        render(<IntlProvider locale="en" messages={messages}><MemoryRouter><DashboardPage /></MemoryRouter></IntlProvider>);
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

    it('keeps all materials reachable while the review queue is pending', () => {
        jest.mocked(DictionaryService.fetchDashboardStats).mockReturnValueOnce(new Promise(() => {}));
        render(<IntlProvider locale="en"><MemoryRouter><DashboardPage /></MemoryRouter></IntlProvider>);
        expect(screen.getByRole('link', { name: 'Materials' })).toHaveAttribute('href', '#materials');
        expect(screen.getByRole('link', { name: 'Books' })).toHaveAccessibleDescription('EPUB · TXT');
        expect(screen.getByRole('link', { name: 'Movies' })).toHaveAccessibleDescription('MP4 · MKV');
        expect(document.querySelector('a[href="/learning"]')).toBeNull();
    });

    it('keeps the same entrance until the first phrase and plan are ready', async () => {
        let plan!: (stats: Awaited<ReturnType<typeof DictionaryService.fetchDashboardStats>>) => void;
        let phrase!: (page: Awaited<ReturnType<typeof DictionaryService.fetchRecallPhrases>>) => void;
        jest.mocked(DictionaryService.fetchDashboardStats).mockReturnValueOnce(new Promise(resolve => { plan = resolve; }));
        jest.mocked(DictionaryService.fetchRecallPhrases).mockReturnValueOnce(new Promise(resolve => { phrase = resolve; }));
        render(<IntlProvider locale="en"><MemoryRouter><DashboardPage /></MemoryRouter></IntlProvider>);
        const status = screen.getByRole('status', { name: 'Loading' });
        expect(screen.queryByText('Today’s plan')).toBeNull();
        expect(screen.queryByText('Loading a phrase…')).toBeNull();
        expect(screen.queryByRole('button', { name: /Loading/ })).toBeNull();
        await act(async () => plan({ totalWords: 5, sessionCards: 2, newWords: 0, learningWords: 1,
            dueToday: 2, streakDays: 2, reviewedToday: false }));
        expect(status).toBeInTheDocument();
        expect(screen.queryByRole('link', { name: /Start Review/ })).toBeNull();
        await act(async () => phrase({ phrases: [{ word: 'notice', answer: 'to observe' }], nextCursor: null }));
        expect(status).not.toBeInTheDocument();
        expect(screen.getByText('notice')).toBeVisible();
        expect(screen.getByRole('link', { name: /Start Review/ })).toBeVisible();
    });

    it('releases a ready plan even if the phrase request stalls', async () => {
        jest.mocked(DictionaryService.fetchRecallPhrases).mockReturnValueOnce(new Promise(() => {}));
        show();
        expect(await screen.findByRole('link', { name: /Start Review/ })).toBeVisible();
        expect(screen.queryByRole('status', { name: 'Loading' })).toBeNull();
        expect(screen.queryByText('Loading a phrase…')).toBeNull();
        expect(screen.getByRole('status', { name: 'Loading a phrase…' })).toBeInTheDocument();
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
        const examples = /^(let’s call it a day|break a leg|piece of cake|i’m all ears)$/;
        const first = (await screen.findByText(examples)).textContent;
        expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Save your first phrase');
        expect(screen.getByText(/word in the subtitles/i)).toBeVisible();
        fireEvent.click(screen.getByRole('button', { name: 'Show meaning' }));
        fireEvent.click(screen.getByRole('button', { name: 'Next phrase' }));
        expect(screen.getByText(examples).textContent).not.toBe(first);
        expect(screen.getByText(/Example/)).toBeInTheDocument();
        expect(screen.getByRole('link', { name: 'Choose a video' })).toHaveAttribute('href', '/videos');
        expect(DictionaryService.fetchRecallPhrases).not.toHaveBeenCalled();
        expect(localStorage.getItem('substreamedu_pending_save_word')).toBeNull();
    });

    it('omits inconsistent session details while keeping the actual session size', async () => {
        jest.mocked(DictionaryService.fetchDashboardStats).mockResolvedValueOnce({
            totalWords: 9, newWords: 0, learningWords: 1, streakDays: 0, dueToday: 5,
            sessionCards: 7, sessionDueCards: 5, sessionNewCards: 3,
        });
        render(<IntlProvider locale="en"><MemoryRouter><DashboardPage /></MemoryRouter></IntlProvider>);
        expect(await screen.findByText('Review 7 cards')).toBeInTheDocument();
        expect(screen.queryByText(/to review ·/)).toBeNull();
    });

    it('keeps keyboard focus through a reveal and a slow next page', async () => {
        let finish!: (page: { phrases: { word: string; answer: string }[]; nextCursor: null }) => void;
        jest.mocked(DictionaryService.fetchRecallPhrases)
            .mockResolvedValueOnce({ phrases: [{ word: 'notice', answer: 'to observe' }], nextCursor: 24 })
            .mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
        show();
        const action = await screen.findByRole('button', { name: 'Show meaning' });
        action.focus();
        fireEvent.click(action);
        expect(screen.queryByText('Recall the meaning')).toBeNull();
        expect(screen.getByText('to observe')).toBeVisible();
        expect(screen.getByRole('button', { name: 'Next phrase' })).toHaveFocus();
        fireEvent.click(action);
        expect(action).toHaveAttribute('aria-disabled', 'true');
        expect(screen.queryByRole('status', { name: 'Loading' })).toBeNull();
        expect(screen.getByRole('link', { name: /Start Review/ })).toBeVisible();
        expect(screen.queryByText('to observe')).toBeNull();
        fireEvent.click(action);
        expect(DictionaryService.fetchRecallPhrases).toHaveBeenCalledTimes(2);
        await act(async () => finish({ phrases: [{ word: 'odd', answer: 'strange' }], nextCursor: null }));
        expect(screen.getByRole('button', { name: 'Show meaning' })).toHaveFocus();
        expect(screen.getByText('odd')).toBeVisible();
        expect(screen.queryByText('strange')).toBeNull();
    });

    it('hides the meaning until it is asked for and then moves to the next phrase', async () => {
        jest.mocked(DictionaryService.fetchRecallPhrases).mockResolvedValue({ nextCursor: null, phrases: [
            { word: 'notice', answer: 'to observe' }, { word: 'odd', answer: 'strange' },
        ] });
        const answers: Record<string, string> = { notice: 'to observe', odd: 'strange' };
        show();
        const first = (await screen.findByText(/^(notice|odd)$/)).textContent || '';
        const second = first === 'odd' ? 'notice' : 'odd';
        expect(screen.queryByText(answers[first])).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: 'Show meaning' }));
        expect(screen.getByText(answers[first])).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Next phrase' }));
        expect(screen.getByText(second)).toBeInTheDocument();
        expect(screen.queryByText(answers[second])).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: 'Show meaning' }));
        fireEvent.click(screen.getByRole('button', { name: 'Next phrase' }));
        expect(screen.getByText(first)).toBeInTheDocument();
        expect(screen.queryByText(answers[first])).toBeNull();
        expect(DictionaryService.fetchRecallPhrases).toHaveBeenCalledTimes(1);
    });

    it('continues past five, skips duplicate pages and reshuffles the full deck', async () => {
        const phrases = ['odd', 'even', 'slow', 'fast', 'cold', 'warm'].map(word => ({ word, answer: 'meaning' }));
        const fetch = jest.mocked(DictionaryService.fetchRecallPhrases);
        fetch.mockResolvedValueOnce({ phrases, nextCursor: 24 })
            .mockResolvedValueOnce({ phrases: [{ word: 'ODD', answer: 'other' }], nextCursor: 48 })
            .mockResolvedValueOnce({ phrases: [{ word: 'late', answer: 'later' }], nextCursor: null });
        show();
        const words = /^(odd|even|slow|fast|cold|warm|late)$/;
        const seen = new Set<string>();
        for (let i = 0; i < 14; i++) {
            const word = (await screen.findByText(words)).textContent || '';
            if (i === 6) expect(word).toBe('late');
            if (i === 7) {
                expect(word).not.toBe('late');
                seen.clear();
            }
            expect(seen.has(word)).toBe(false);
            seen.add(word);
            fireEvent.click(screen.getByRole('button', { name: 'Show meaning' }));
            fireEvent.click(screen.getByRole('button', { name: 'Next phrase' }));
        }
        expect(fetch.mock.calls).toEqual([[0], [24], [48]]);
    });

    it('retries a failed continuation without starting over', async () => {
        const fetch = jest.mocked(DictionaryService.fetchRecallPhrases);
        fetch.mockResolvedValueOnce({ phrases: [{ word: 'odd', answer: 'strange' }], nextCursor: 24 })
            .mockRejectedValueOnce(new Error('offline'))
            .mockResolvedValueOnce({ phrases: [{ word: 'warm', answer: 'hot' }], nextCursor: null });
        show();
        await screen.findByText('odd');
        fireEvent.click(screen.getByRole('button', { name: 'Show meaning' }));
        fireEvent.click(screen.getByRole('button', { name: 'Next phrase' }));
        fireEvent.click(await screen.findByRole('button', { name: 'Retry' }));
        expect(await screen.findByText('warm')).toBeInTheDocument();
        expect(fetch.mock.calls).toEqual([[0], [24], [24]]);
    });

    it('keeps the meaning open when the button is pressed the moment it appears', async () => {
        jest.mocked(DictionaryService.fetchRecallPhrases).mockImplementation(() => new Promise(resolve => {
            setTimeout(() => resolve({ phrases: [{ word: 'notice', answer: 'to observe' }], nextCursor: null }), 30);
        }));
        // After a render longer than 5 ms React lets the browser handle a press before it runs the effects.
        const slowMessages = Object.defineProperty({ ...enMessages }, 'plan.show', {
            enumerable: true,
            get() {
                const start = performance.now();
                while (performance.now() - start < 12);
                return 'Show meaning';
            },
        });
        const press = new MutationObserver(() => {
            const button = screen.queryByRole('button', { name: 'Show meaning' });
            if (!button) return;
            press.disconnect();
            fireEvent.click(button);
        });
        press.observe(document.body, { childList: true, subtree: true });
        show(8, 2, slowMessages);
        await waitFor(() => expect(DictionaryService.fetchRecallPhrases).toHaveBeenCalled());
        await screen.findByText('notice');
        await act(() => new Promise(resolve => { setTimeout(resolve, 50); }));
        expect(screen.getByText('to observe')).toBeInTheDocument();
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

    it('lets the learner retry when the phrases did not load', async () => {
        jest.mocked(DictionaryService.fetchRecallPhrases)
            .mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ phrases: [{ word: 'notice', answer: 'to observe' }], nextCursor: null });
        show();
        expect(await screen.findByText('Could not load a phrase')).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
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

describe('a practice session left halfway', () => {
    const show = async () => {
        render(<IntlProvider locale="en" messages={enMessages}><MemoryRouter><DashboardPage /></MemoryRouter></IntlProvider>);
        await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).not.toHaveTextContent('Today’s plan'));
        return screen.getByRole('heading', { level: 1 });
    };
    const leave = (session: object = {}) => sessionStorage.setItem(sessionKey('alice'), JSON.stringify({
        sessionId: '1', filterKey: getFilterKey(DEFAULT_SRS_FILTERS), wordIds: [101], repeats: [{ id: 101, reviewId: 'r1', expectedReviews: 0 }],
        currentIndex: 0, answeredIds: [101], startTime: Date.now(), ...session,
    }));

    beforeEach(() => {
        jest.clearAllMocks();
        (useRecentVideos as jest.Mock).mockReturnValue([[], jest.fn(), jest.fn()]);
        sessionStorage.clear();
        localStorage.setItem('userId', 'alice');
        jest.mocked(GroupService.listMyAssignments).mockResolvedValue([]);
        jest.mocked(BookStorage.getAllProgress).mockResolvedValue({});
        jest.mocked(DictionaryService.fetchDashboardStats).mockResolvedValue({
            totalWords: 40, newWords: 0, learningWords: 5, dueToday: 0, sessionCards: 0, streakDays: 1,
        });
        jest.mocked(DictionaryService.fetchSRSToday).mockResolvedValue({ cards: [], totalDictionarySize: 40 });
        jest.mocked(DictionaryService.fetchReviewRepeat).mockResolvedValue({ id: 101, totalReviews: 1 });
    });
    afterEach(() => { sessionStorage.clear(); localStorage.clear(); });

    it('counts the card to repeat that practice still holds', async () => {
        leave();
        expect(await show()).toHaveTextContent('Review 1 card');
        expect(DictionaryService.fetchReviewRepeat).toHaveBeenCalledWith(101, 'r1', 0);
    });

    it('does not count a card that was repeated elsewhere', async () => {
        leave();
        jest.mocked(DictionaryService.fetchReviewRepeat).mockResolvedValue(null);
        expect(await show()).toHaveTextContent('No cards due');
    });

    it.each([['yesterday', { startTime: Date.now() - 864e5 }], ['other filters', { filterKey: 'other' }]])('leaves out a session of %s', async (_, session) => {
        leave(session);
        expect(await show()).toHaveTextContent('No cards due');
        expect(DictionaryService.fetchSRSToday).not.toHaveBeenCalled();
    });

    it('keeps the plan of the server when the session cannot be read', async () => {
        leave();
        jest.mocked(DictionaryService.fetchSRSToday).mockRejectedValue(new Error('offline'));
        expect(await show()).toHaveTextContent('No cards due');
    });
});

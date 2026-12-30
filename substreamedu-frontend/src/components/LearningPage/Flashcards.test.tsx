import React from 'react';
import fs from 'fs';
import { webcrypto } from 'crypto';
import path from 'path';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { IntlProvider } from 'react-intl';
import { MemoryRouter } from 'react-router-dom';
import FlashcardsGame from './Flashcards';
import { DictionaryService } from '../../services/DictionaryService';
import { LanguageContext } from '../LanguageContext';
import enMessages from '../../locales/en.json';

jest.mock('lucide-react/dist/esm/icons/refresh-cw', () => () => <span data-testid="icon-refresh-cw" />);
jest.mock('lucide-react/dist/esm/icons/play', () => () => <span data-testid="icon-play" />);
jest.mock('lucide-react/dist/esm/icons/book-open', () => () => <span data-testid="icon-book-open" />);
jest.mock('lucide-react/dist/esm/icons/layout', () => () => <span data-testid="icon-layout" />);
jest.mock('lucide-react/dist/esm/icons/languages', () => () => <span data-testid="icon-languages" />);
jest.mock('lucide-react/dist/esm/icons/sparkles', () => () => <span data-testid="icon-sparkles" />);
jest.mock('lucide-react/dist/esm/icons/message-square', () => () => <span data-testid="icon-message-square" />);
jest.mock('lucide-react/dist/esm/icons/check', () => () => <span data-testid="icon-check" />);
jest.mock('lucide-react/dist/esm/icons/alert-circle', () => () => <span data-testid="icon-alert-circle" />);
jest.mock('lucide-react/dist/esm/icons/rotate-ccw', () => () => <span data-testid="icon-rotate-ccw" />);
jest.mock('lucide-react/dist/esm/icons/volume-2', () => () => <span data-testid="icon-volume-2" />);
jest.mock('lucide-react/dist/esm/icons/eye', () => () => <span data-testid="icon-eye" />);
jest.mock('lucide-react/dist/esm/icons/eye-off', () => () => <span data-testid="icon-eye-off" />);
jest.mock('lucide-react/dist/esm/icons/x', () => () => <span data-testid="icon-x" />);
jest.mock('lucide-react/dist/esm/icons/arrow-right', () => () => <span data-testid="icon-arrow-right" />);
jest.mock('lucide-react/dist/esm/icons/sliders-horizontal', () => () => <span data-testid="icon-sliders" />);
jest.mock('lucide-react/dist/esm/icons/pen-line', () => () => <span data-testid="icon-pen-line" />);

jest.mock('../../services/DictionaryService', () => ({
  DictionaryService: {
    fetchSRSToday: jest.fn(),
    reviewCard2Button: jest.fn(),
    fetchReviewRepeat: jest.fn(),
    refreshSRSSession: jest.fn(),
    generateSessionSummary: jest.fn(),
    evaluateSentencePair: jest.fn(),
  },
}));

jest.mock('../../hooks/useTTS', () => ({
  useTTS: () => ({
    play: jest.fn(),
    playingItemId: null,
  }),
}));

const mockCards = [
  {
    id: 101,
    totalReviews: 0,
    resourceName: 'Movie 1',
    highlightedText: 'tenure',
    translatedText: 'бессрочный контракт',
    context: 'He finally got tenure at university.',
    note: '',
    definition: 'permanent academic appointment',
    imageUrl: null,
    transcription: 'ˈtenjər',
    repetitionLevel: 0,
    interval: 0,
    easeFactor: 2.5,
    nextRepetitionDate: '2026-09-03',
    cardType: 0,
  },
  {
    id: 102,
    totalReviews: 0,
    resourceName: 'Movie 2',
    highlightedText: 'serendipity',
    translatedText: 'счастливая случайность',
    context: 'Finding this was pure serendipity.',
    note: '',
    definition: 'valuable discovery by chance',
    imageUrl: null,
    transcription: 'ˌserənˈdɪpəti',
    repetitionLevel: 0,
    interval: 0,
    easeFactor: 2.5,
    nextRepetitionDate: '2026-09-03',
    cardType: 0,
  },
];

const renderComponent = () => {
  return render(
    <IntlProvider locale="en" messages={enMessages}>
      <MemoryRouter>
        <LanguageContext.Provider
          value={{
            learningLanguage: 'en',
            fluentLanguage: 'ru',
            setLearningLanguage: jest.fn(),
            setFluentLanguage: jest.fn(),
          }}
        >
          <FlashcardsGame />
        </LanguageContext.Provider>
      </MemoryRouter>
    </IntlProvider>
  );
};

describe('Flashcards SRS Session Queue Invariants', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.clear();
    localStorage.setItem('userId', 'alice');
    Object.defineProperty(window, 'crypto', { configurable: true, value: webcrypto });
    sessionStorage.clear();

    (DictionaryService.fetchReviewRepeat as jest.Mock).mockReset();
    (DictionaryService.fetchSRSToday as jest.Mock).mockResolvedValue({
      cards: [...mockCards],
      totalDictionarySize: 2,
    });

    (DictionaryService.reviewCard2Button as jest.Mock).mockResolvedValue({
      card: mockCards[0],
      nextIntervalDays: 1,
      repeatInSession: false,
      stability: 1.0,
      retrievability: 1.0,
      isLeech: false,
    });

    (DictionaryService.generateSessionSummary as jest.Mock).mockResolvedValue({
      originalStory: 'Story text',
      fluentStory: 'Fluent story text',
      questions: ['Question 1'],
    });
  });

  it('waits for the server deadline instead of immediately asking the same word', async () => {
    (DictionaryService.fetchSRSToday as jest.Mock).mockResolvedValueOnce({ cards: [mockCards[0]], totalDictionarySize: 1 });
    (DictionaryService.reviewCard2Button as jest.Mock).mockResolvedValueOnce({
      repeatInSession: true, learningDue: new Date(Date.now() + 600000).toISOString(),
    });
    renderComponent();
    await screen.findByRole('heading', { name: 'tenure' });
    fireEvent.click(screen.getByText(/show answer/i));
    fireEvent.click(screen.getByRole('button', { name: enMessages['flashcards.again'] }));
    await screen.findByText(/next review at/i);
    expect(screen.queryByText(/show answer/i)).toBeNull();
    expect(DictionaryService.reviewCard2Button).toHaveBeenCalledTimes(1);
  });

  describe('after a session', () => {
    const today = DictionaryService.fetchSRSToday as jest.Mock;
    const due = '2030-01-05T15:31:20Z';
    const forgetOnly = async (left: () => Promise<unknown>) => {
      today.mockResolvedValueOnce({ cards: [mockCards[0]], totalDictionarySize: 200, remainingToday: 151 }).mockImplementationOnce(left);
      (DictionaryService.reviewCard2Button as jest.Mock).mockResolvedValueOnce({ repeatInSession: true, learningDue: due });
      renderComponent();
      await screen.findByRole('heading', { name: 'tenure' });
      fireEvent.click(screen.getByText(/show answer/i));
      fireEvent.click(screen.getByRole('button', { name: enMessages['flashcards.again'] }));
      await screen.findByRole('heading', { name: enMessages['flashcards.packDone'] });
    };
    const more = () => screen.queryByRole('button', { name: enMessages['flashcards.studyMore'] });

    it('shows what is left and opens the next cards while forgotten words wait', async () => {
      await forgetOnly(async () => ({ cards: [mockCards[1]], totalDictionarySize: 200, remainingToday: 150, forgottenWords: 3, nextLearningDue: due }));
      expect(await screen.findByText('150 cards left for today')).toBeVisible();
      // 15:31:20 is shown as the next full minute, when the word is ready for sure.
      const time = new Intl.DateTimeFormat('en', { hour: 'numeric', minute: '2-digit' }).format(new Date('2030-01-05T15:32:00Z'));
      expect(screen.getByText((_, node) => node?.tagName === 'P'
        && node.textContent!.replace(/\s/g, ' ') === `3 forgotten words come back, the first at ${time}`.replace(/\s/g, ' '))).toBeVisible();
      expect(screen.queryByText(enMessages['recall.break'])).toBeNull();
      today.mockResolvedValueOnce({ cards: [mockCards[1]], totalDictionarySize: 200, remainingToday: 150 });
      fireEvent.click(more()!);
      expect(await screen.findByRole('heading', { name: 'serendipity' })).toBeVisible();
    });

    it('offers no more cards when only forgotten words are left', async () => {
      await forgetOnly(async () => ({ cards: [], totalDictionarySize: 200, remainingToday: 0, forgottenWords: 1, nextLearningDue: due }));
      expect(await screen.findByText(/1 forgotten word comes back at/)).toBeVisible();
      expect(more()).toBeNull();
      expect(screen.queryByText(/left for today/)).toBeNull();
    });

    it('keeps the way on when the count fails', async () => {
      await forgetOnly(() => Promise.reject(Error('offline')));
      await waitFor(() => expect(more()).toBeVisible());
      expect(screen.getByText(/next review at/i)).toBeVisible();
    });
  });

  it('explains when the reverse direction unlocks in an otherwise empty deck', async () => {
    (DictionaryService.fetchSRSToday as jest.Mock).mockResolvedValueOnce({
      cards: [], totalDictionarySize: 1, nextProductionDate: '2027-02-10',
    });
    renderComponent();
    expect(await screen.findByText(/Reverse practice from Feb 10/)).toBeVisible();
  });

  it('does not count a deferred miss as a success', async () => {
    (DictionaryService.reviewCard2Button as jest.Mock).mockResolvedValueOnce({
      repeatInSession: true, learningDue: new Date(Date.now() + 600000).toISOString(),
    });
    renderComponent();
    await screen.findByRole('heading', { name: 'tenure' });
    fireEvent.click(screen.getByText(/show answer/i));
    fireEvent.keyDown(window, { key: '1' });
    await screen.findByRole('heading', { name: 'serendipity' });
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0');
  });

  it('replays only after reveal and keeps the card and rating untouched on source failure', async () => {
    (DictionaryService.fetchSRSToday as jest.Mock).mockResolvedValue({
      cards: [{ ...mockCards[0], sourceUrl: 'https://example.org/movie.mp4', timestampSec: 65 }, mockCards[1]],
      totalDictionarySize: 2,
    });
    renderComponent();
    await screen.findByRole('heading', { name: 'tenure' });
    expect(screen.queryByText(/Replay scene/)).toBeNull();
    fireEvent.click(screen.getByText(/show answer/i));
    const trigger = screen.getByRole('button', { name: /Replay scene.*1:05/ });
    expect(document.querySelector('video')).toBeNull();
    fireEvent.click(trigger);
    const dialog = screen.getByRole('dialog');
    const video = dialog.querySelector('video')!;
    fireEvent.loadedMetadata(video);
    expect(video.currentTime).toBe(65);
    for (const key of ['2', 'ArrowRight', '1']) fireEvent.keyDown(window, { key });
    fireEvent.error(video);
    expect(dialog).toHaveTextContent('Scene unavailable');
    expect(dialog).toHaveTextContent(mockCards[0].context);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(trigger).toHaveFocus();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByRole('heading', { name: 'tenure' })).toBeVisible();
    expect(DictionaryService.reviewCard2Button).not.toHaveBeenCalled();
  });

  it('waits for the final receipt and sends the original operation again after reconnect', async () => {
    const send = DictionaryService.reviewCard2Button as jest.Mock;
    (DictionaryService.fetchSRSToday as jest.Mock).mockResolvedValue({ cards: [mockCards[0]], totalDictionarySize: 1 });
    renderComponent();
    await screen.findByRole('heading', { name: 'tenure' });
    const online = jest.spyOn(window.navigator, 'onLine', 'get').mockReturnValue(false);
    try {
      fireEvent.click(screen.getByText(/show answer/i));
      fireEvent.keyDown(window, { key: '2' });
      await screen.findByText(/offline.*saved on this device/i);
      expect(send).not.toHaveBeenCalled();
      expect(DictionaryService.generateSessionSummary).not.toHaveBeenCalled();
      const saved = localStorage.getItem(Object.keys(localStorage).find(k => k.startsWith('srs:reviews:'))!)!;
      expect(saved).not.toContain('tenure');
      online.mockReturnValue(true);
      fireEvent(window, new Event('online'));
      await waitFor(() => expect(send).toHaveBeenCalledTimes(1));
      expect(send.mock.calls[0][3]).toEqual({ reviewId: JSON.parse(saved)[0].reviewId, expectedReviews: 0 });
      await waitFor(() => expect(DictionaryService.generateSessionSummary).toHaveBeenCalledTimes(1));
    } finally { online.mockRestore(); }
  });

  it('does not miss reconnect before the offline notice has rendered', async () => {
    renderComponent();
    await screen.findByRole('heading', { name: 'tenure' });
    const connection = jest.spyOn(window.navigator, 'onLine', 'get').mockReturnValue(false);
    try {
      fireEvent.click(screen.getByText(/show answer/i));
      fireEvent.keyDown(window, { key: '2' });
      connection.mockReturnValue(true);
      fireEvent(window, new Event('online'));
      await screen.findByRole('heading', { name: 'serendipity' });
      expect(DictionaryService.reviewCard2Button).toHaveBeenCalledTimes(1);
    } finally { connection.mockRestore(); }
  });

  it('restores a confirmed repeat omitted from the daily deck after reload', async () => {
    const send = DictionaryService.reviewCard2Button as jest.Mock;
    send.mockRejectedValueOnce(Error('timeout')).mockResolvedValueOnce({ repeatInSession: true });
    const page = renderComponent();
    await screen.findByRole('heading', { name: 'tenure' });
    fireEvent.click(screen.getByText(/show answer/i));
    fireEvent.keyDown(window, { key: '2' });
    await screen.findByRole('button', { name: 'Retry' });
    page.unmount();
    (DictionaryService.fetchSRSToday as jest.Mock).mockResolvedValue({ cards: [], totalDictionarySize: 1 });
    (DictionaryService.fetchReviewRepeat as jest.Mock).mockResolvedValue({ ...mockCards[0], totalReviews: 1 });
    renderComponent();
    await screen.findByRole('heading', { name: 'tenure' });
    fireEvent.click(screen.getByText(/show answer/i));
    fireEvent.keyDown(window, { key: '2' });
    await waitFor(() => expect(send).toHaveBeenCalledTimes(3));
    expect(send.mock.calls[2][3].expectedReviews).toEqual(1);
  });

  it('keeps an earlier confirmed repeat when the next answer is interrupted', async () => {
    const send = DictionaryService.reviewCard2Button as jest.Mock;
    send.mockResolvedValueOnce({ repeatInSession: true }).mockRejectedValueOnce(Error('timeout'));
    const page = renderComponent();
    for (const name of ['tenure', 'serendipity']) {
      await screen.findByRole('heading', { name });
      fireEvent.click(screen.getByText(/show answer/i));
      fireEvent.keyDown(window, { key: '2' });
    }
    await screen.findByRole('button', { name: 'Retry' });
    page.unmount();
    (DictionaryService.fetchSRSToday as jest.Mock).mockResolvedValue({ cards: [], totalDictionarySize: 2 });
    const repeat = DictionaryService.fetchReviewRepeat as jest.Mock;
    repeat.mockResolvedValueOnce({ ...mockCards[0], totalReviews: 1 });
    const recovered = renderComponent();
    await screen.findByRole('heading', { name: 'tenure' });
    expect(repeat).toHaveBeenCalledWith(101, send.mock.calls[0][3].reviewId, 0);
    recovered.unmount();
    repeat.mockResolvedValueOnce(null);
    renderComponent();
    await waitFor(() => expect(repeat).toHaveBeenCalledTimes(2));
    expect(screen.queryByText('tenure')).not.toBeInTheDocument();
  });

  it('blocks an earlier account after a switch during initial loading', async () => {
    let finish!: (data: unknown) => void;
    (DictionaryService.fetchSRSToday as jest.Mock).mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
    renderComponent();
    await waitFor(() => expect(DictionaryService.fetchSRSToday).toHaveBeenCalled());
    localStorage.setItem('userId', 'bob');
    fireEvent(window, new Event('storage'));
    finish({ cards: mockCards, totalDictionarySize: 2 });
    await screen.findByRole('button', { name: 'Reload' });
    expect(screen.queryByText('tenure')).not.toBeInTheDocument();
  });

  it('replays after remount and requires acknowledgement before refreshing a stale card', async () => {
    const send = DictionaryService.reviewCard2Button as jest.Mock;
    send.mockRejectedValueOnce(Error('timeout')).mockRejectedValueOnce({ response: { status: 409, data: { code: 'review_conflict' } } });
    const page = renderComponent();
    await screen.findByRole('heading', { name: 'tenure' });
    fireEvent.click(screen.getByText(/show answer/i));
    fireEvent.keyDown(window, { key: '2' });
    await screen.findByRole('button', { name: 'Retry' });
    page.unmount();
    renderComponent();
    const dismiss = await screen.findByRole('button', { name: /dismiss outdated answer/i });
    expect(send.mock.calls[1]).toEqual(send.mock.calls[0]);
    expect(DictionaryService.fetchSRSToday).toHaveBeenCalledTimes(1);
    (DictionaryService.fetchSRSToday as jest.Mock).mockRejectedValueOnce(Error('offline'));
    fireEvent.click(dismiss);
    const retry = await screen.findByRole('button', { name: 'Retry' });
    expect(screen.queryByText('tenure')).not.toBeInTheDocument();
    fireEvent.click(retry);
    await screen.findByRole('heading', { name: 'tenure' });
    expect(DictionaryService.fetchSRSToday).toHaveBeenCalledTimes(3);
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('requires 2 rounds for new cards when rating "Good" (FSRS repeatInSession flow)', async () => {
    // Round 1 returns repeatInSession: true, Round 2 returns repeatInSession: false
    const reviewCounts: Record<number, number> = { 101: 0, 102: 0 };
    (DictionaryService.reviewCard2Button as jest.Mock).mockImplementation((id: number) => {
      reviewCounts[id] = (reviewCounts[id] || 0) + 1;
      const isFirstPass = reviewCounts[id] === 1;
      return Promise.resolve({
        card: mockCards.find(c => c.id === id) || mockCards[0],
        nextIntervalDays: isFirstPass ? 0 : 1,
        repeatInSession: isFirstPass, // 1st pass: repeat in session, 2nd pass: graduate
        stability: 1.0,
        retrievability: 1.0,
        isLeech: false,
      });
    });

    renderComponent();

    // No start gate: the first card is interactive immediately
    await screen.findByRole('heading', { level: 1, name: 'tenure' });

    // --- ROUND 1 ---
    // Card 1: 'tenure'
    expect(screen.getByRole('heading', { level: 1, name: 'tenure' })).toBeInTheDocument();
    fireEvent.click(screen.getByText(/show answer/i));
    fireEvent.keyDown(window, { key: '2' });

    await waitFor(() => {
      expect(DictionaryService.reviewCard2Button).toHaveBeenCalledWith(101, 'remember', expect.any(Number), expect.objectContaining({ reviewId: expect.any(String), expectedReviews: expect.any(Number) }));
    });

    // Card 2: 'serendipity'
    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'serendipity' })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText(/show answer/i));
    fireEvent.keyDown(window, { key: '2' });

    await waitFor(() => {
      expect(DictionaryService.reviewCard2Button).toHaveBeenCalledWith(102, 'remember', expect.any(Number), expect.objectContaining({ reviewId: expect.any(String), expectedReviews: expect.any(Number) }));
    });

    // --- ROUND 2 (Both cards must repeat in session!) ---
    // Card 1: 'tenure' appears again for round 2
    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'tenure' })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText(/show answer/i));
    fireEvent.keyDown(window, { key: '2' });

    // Card 2: 'serendipity' appears again for round 2
    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'serendipity' })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText(/show answer/i));
    fireEvent.keyDown(window, { key: '2' });

    // Total review calls must be exactly 4 (2 rounds for each of the 2 cards)
    await waitFor(() => {
      expect(DictionaryService.reviewCard2Button).toHaveBeenCalledTimes(4);
    });

    // Clean session finish
    await waitFor(() => {
      expect(screen.getByText('Story text')).toBeInTheDocument();
    });
  });

  it('requires 3 rounds for a card when rating "Again" (1 time) and "Good" (2 times)', async () => {
    // Card 101: 1st review is Again, 2nd is Good (repeatInSession: true), 3rd is Good (graduate)
    // Card 102: review card that graduates immediately on 1st Good
    const reviewCounts: Record<number, number> = { 101: 0, 102: 0 };
    (DictionaryService.reviewCard2Button as jest.Mock).mockImplementation((id: number, _rating: string) => {
      reviewCounts[id] = (reviewCounts[id] || 0) + 1;
      if (id === 102) {
        return Promise.resolve({
          card: mockCards[1],
          nextIntervalDays: 1,
          repeatInSession: false,
          stability: 1.0,
          retrievability: 1.0,
          isLeech: false,
        });
      }
      // id === 101
      const count = reviewCounts[101];
      const repeatInSession = count < 3; // Repeats on round 1 (again) and round 2 (good step 1)
      return Promise.resolve({
        card: mockCards[0],
        nextIntervalDays: repeatInSession ? 0 : 1,
        repeatInSession,
        stability: 1.0,
        retrievability: 1.0,
        isLeech: false,
      });
    });

    renderComponent();

    // No start gate: the first card is interactive immediately
    await screen.findByRole('heading', { level: 1, name: 'tenure' });

    // --- ROUND 1 ---
    // Card 1 ('tenure'): Rate "Again" (Don't know)
    expect(screen.getByRole('heading', { level: 1, name: 'tenure' })).toBeInTheDocument();
    fireEvent.click(screen.getByText(/show answer/i));
    fireEvent.keyDown(window, { key: '1' });

    await waitFor(() => {
      expect(DictionaryService.reviewCard2Button).toHaveBeenCalledWith(101, 'forgot', expect.any(Number), expect.objectContaining({ reviewId: expect.any(String), expectedReviews: expect.any(Number) }));
    });

    // Card 2 ('serendipity'): Rate "Good" -> completes immediately
    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'serendipity' })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText(/show answer/i));
    fireEvent.keyDown(window, { key: '2' });

    await waitFor(() => {
      expect(DictionaryService.reviewCard2Button).toHaveBeenCalledWith(102, 'remember', expect.any(Number), expect.objectContaining({ reviewId: expect.any(String), expectedReviews: expect.any(Number) }));
    });

    // --- ROUND 2 ---
    // Card 1 ('tenure') reappears: Rate "Good" (Step 1 -> repeats in session)
    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'tenure' })).toBeInTheDocument();
      expect(screen.getByText(/show answer/i)).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText(/show answer/i));
    fireEvent.keyDown(window, { key: '2' });

    await waitFor(() => {
      expect(DictionaryService.reviewCard2Button).toHaveBeenCalledTimes(3);
    });

    // --- ROUND 3 ---
    // Card 1 ('tenure') reappears for the 3rd time: Rate "Good" (Step 2 -> graduates)
    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'tenure' })).toBeInTheDocument();
      expect(screen.getByText(/show answer/i)).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText(/show answer/i));
    fireEvent.keyDown(window, { key: '2' });

    // Total review calls: 4 (101: forgot, 102: remember, 101: remember, 101: remember)
    // Card 101 took exactly 3 passes!
    await waitFor(() => {
      expect(DictionaryService.reviewCard2Button).toHaveBeenCalledTimes(4);
    });

    // Clean session finish
    await waitFor(() => {
      expect(screen.getByText('Story text')).toBeInTheDocument();
    });
  });

  it('shows the first card without a "Start learning" gate', async () => {
    renderComponent();

    await screen.findByRole('heading', { level: 1, name: 'tenure' });
    expect(screen.queryByRole('button', { name: /start learning/i })).not.toBeInTheDocument();
  });

  it('renders desktop drag hint and mobile swipe hint with responsive media query rules', async () => {
    renderComponent();
    await screen.findByRole('heading', { level: 1, name: 'tenure' });

    expect(screen.queryByText(/if you remember/i)).toBeNull(); // Nothing to rate before the answer is shown.
    fireEvent.click(screen.getByText(/show answer/i));
    expect(screen.getByText(enMessages['flashcards.dragInstruction'])).toBeInTheDocument();
    expect(screen.getByText(enMessages['flashcards.swipeInstruction'])).toBeInTheDocument();

    const cssContent = fs.readFileSync(path.resolve(__dirname, 'Flashcards.module.css'), 'utf-8');
    expect(cssContent).toMatch(/\.swipeInstructionDesktop\s*\{[^}]*display:\s*inline/);
    expect(cssContent).toMatch(/\.swipeInstructionMobile\s*\{[^}]*display:\s*none/);
    expect(cssContent).toMatch(/@media\s*\(hover:\s*none\),\s*\(pointer:\s*coarse\),\s*\(max-width:\s*768px\)/);
  });

  it('offers ways to add first words when the dictionary is empty', async () => {
    (DictionaryService.fetchSRSToday as jest.Mock).mockResolvedValue({ cards: [], totalDictionarySize: 0 });
    renderComponent();
    expect(await screen.findByRole('link', { name: 'Videos' })).toHaveAttribute('href', '/videos');
    expect(screen.getByRole('link', { name: 'Books' })).toHaveAttribute('href', '/books');
    expect(screen.getByRole('link', { name: /dashboard/i })).toHaveAttribute('href', '/dashboard');
  });

  it('distinguishes an empty queue from a completed session', async () => {
    (DictionaryService.fetchSRSToday as jest.Mock).mockResolvedValue({ cards: [], totalDictionarySize: 4 });
    renderComponent();
    expect(await screen.findByRole('heading', { name: 'No cards due today' })).toBeInTheDocument();
    expect(screen.queryByText(enMessages['flashcards.allCardsReviewed'])).toBeNull();
    // The next request would return the same empty deck.
    expect(screen.queryByRole('button', { name: enMessages['flashcards.studyMore'] })).toBeNull();
  });

  it('waits for the cards in the colour of the first one', async () => {
    const { container } = renderComponent();
    const room = () => container.querySelector('[data-room]')!;
    const waiting = room().getAttribute('data-room');
    await screen.findByRole('heading', { level: 1, name: 'tenure' });
    expect(room()).toHaveAttribute('data-room', waiting);
    expect((room() as HTMLElement).style.getPropertyValue('--stage-room')).toBe(`var(--scene-${waiting}-room)`);
  });

  it('answers the very first key press', async () => {
    renderComponent();
    await screen.findByRole('heading', { level: 1, name: 'tenure' });
    fireEvent.keyDown(document.body, { key: ' ' });
    expect(screen.getByRole('button', { name: enMessages['flashcards.good'] })).toBeInTheDocument();
  });

  it('leaves handled arrows, browser shortcuts and composing input to their owners', async () => {
    renderComponent();
    await screen.findByRole('heading', { level: 1, name: 'tenure' });
    const handled = new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true });
    handled.preventDefault();
    fireEvent(document.body, handled);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('tenure');
    fireEvent.keyDown(document.body, { key: 'Enter', isComposing: true });
    expect(screen.getByText(/show answer/i)).toBeInTheDocument();
    fireEvent.keyDown(document.body, { key: 'Enter' });
    for (const modifier of ['metaKey', 'ctrlKey', 'altKey']) {
      fireEvent.keyDown(document.body, { key: '2', [modifier]: true });
    }
    expect(DictionaryService.reviewCard2Button).not.toHaveBeenCalled();
  });

  it('keeps focus and the same card when changing study modes with arrow keys', async () => {
    renderComponent();
    await screen.findByRole('heading', { level: 1, name: 'tenure' });
    const swipe = () => screen.getByRole('button', { name: /Swipe cards/i });
    const pair = () => screen.getByRole('button', { name: /2-Word Sentence/i });
    swipe().focus();
    fireEvent.keyDown(swipe(), { key: 'ArrowRight' });
    expect(pair()).toHaveFocus();
    fireEvent.keyDown(pair(), { key: 'ArrowLeft' });
    expect(swipe()).toHaveFocus();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('tenure');
  });

  it('leaves Enter and Space to a focused button', async () => {
    renderComponent();
    await screen.findByRole('heading', { level: 1, name: 'tenure' });
    fireEvent.keyDown(screen.getByRole('button', { name: /listen/i }), { key: ' ' });
    expect(screen.getByText(/show answer/i)).toBeInTheDocument();
  });

  it('rates with the two buttons and gives every phrase its own room', async () => {
    const { container } = renderComponent();
    await screen.findByRole('heading', { level: 1, name: 'tenure' });
    const first = container.querySelector('[data-room]')!.getAttribute('data-room');
    expect(document.documentElement).toHaveAttribute('data-practice-room');
    fireEvent.click(screen.getByText(/show answer/i));
    fireEvent.click(screen.getByRole('button', { name: enMessages['flashcards.good'] }));
    await screen.findByRole('heading', { level: 1, name: 'serendipity' });
    expect((DictionaryService.reviewCard2Button as jest.Mock).mock.calls[0]).toContain('remember');
    expect(container.querySelector('[data-room]')!.getAttribute('data-room')).not.toBe(first);
  });

  it('progress only advances on Good and never decreases', async () => {
    renderComponent();
    await screen.findByRole('heading', { level: 1, name: 'tenure' });

    const bar = screen.getByRole('progressbar');
    expect(bar).toHaveAttribute('aria-valuenow', '0');
    expect(bar).toHaveAttribute('aria-valuemax', '2');

    // Again on card 1: no progress
    fireEvent.click(screen.getByText(/show answer/i));
    fireEvent.keyDown(window, { key: '1' });
    await screen.findByRole('heading', { level: 1, name: 'serendipity' });
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0');

    // Good on card 2: progress 1
    fireEvent.click(screen.getByText(/show answer/i));
    fireEvent.keyDown(window, { key: '2' });
    await screen.findByRole('heading', { level: 1, name: 'tenure' });
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '1');
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuemax', '2');

    // No checkpoint for short sessions
    expect(screen.queryByText(/cards done/i)).not.toBeInTheDocument();
  });

  describe('checkpoint', () => {
    const manyCards = Array.from({ length: 25 }, (_, i) => ({
      ...mockCards[0],
      id: 1000 + i,
      highlightedText: `word${i}`,
      context: '',
    }));

    const rateGood = async (index: number) => {
      await screen.findByRole('heading', { level: 1, name: `word${index}` });
      fireEvent.click(screen.getByText(/show answer/i));
      fireEvent.keyDown(window, { key: '2' });
    };

    beforeEach(() => {
      (DictionaryService.fetchSRSToday as jest.Mock).mockResolvedValue({
        cards: manyCards,
        totalDictionarySize: 25,
      });
    });

    it('restores an open checkpoint and remembers when it was dismissed', async () => {
      const start = renderComponent();
      for (let i = 0; i < 20; i++) await rateGood(i);
      await screen.findByText('20 cards done');
      start.unmount();
      const restored = renderComponent();
      await screen.findByText('20 cards done');
      fireEvent.click(screen.getByRole('button', { name: /keep going/i }));
      await screen.findByRole('heading', { name: 'word20' });
      restored.unmount();
      renderComponent();
      await screen.findByRole('heading', { name: 'word20' });
      expect(screen.queryByText('20 cards done')).toBeNull();
    });

    it('appears after 20 ratings and "Keep going" resumes the session', async () => {
      renderComponent();
      for (let i = 0; i < 20; i++) {
        await rateGood(i);
      }

      expect(await screen.findByText('20 cards done')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: /keep going/i }));

      expect(await screen.findByRole('heading', { level: 1, name: 'word20' })).toBeInTheDocument();
      expect(screen.queryByText('20 cards done')).not.toBeInTheDocument();
    });

    it('"Finish for today" ends the session without reviewing remaining cards', async () => {
      renderComponent();
      for (let i = 0; i < 20; i++) {
        await rateGood(i);
      }

      await screen.findByText('20 cards done');
      fireEvent.click(screen.getByRole('button', { name: /finish for today/i }));

      expect(await screen.findByText('Story text')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: enMessages['flashcards.iNotedIt'] }));
      expect(screen.getByText(/reviewed 20 cards across 20 unique words/)).toBeVisible();
      expect(screen.queryByText(enMessages['flashcards.allCardsReviewed'])).toBeNull();
      expect(DictionaryService.reviewCard2Button).toHaveBeenCalledTimes(20);
      expect(localStorage.getItem('srs_session_state')).toBeNull();
    });
  });

  it('lets the user skip the story stage and shows localized finish copy', async () => {
    (DictionaryService.generateSessionSummary as jest.Mock).mockReturnValue(new Promise(() => {}));
    renderComponent();

    await screen.findByRole('heading', { level: 1, name: 'tenure' });
    fireEvent.click(screen.getByText(/show answer/i));
    fireEvent.keyDown(window, { key: '2' });
    await screen.findByRole('heading', { level: 1, name: 'serendipity' });
    fireEvent.click(screen.getByText(/show answer/i));
    (DictionaryService.fetchSRSToday as jest.Mock).mockResolvedValueOnce({ cards: [], totalDictionarySize: 2, remainingToday: 0 });
    fireEvent.keyDown(window, { key: '2' });

    fireEvent.click(await screen.findByRole('button', { name: /skip/i }));

    expect(await screen.findByText('All cards have been studied!')).toBeInTheDocument();
    expect(screen.getByText("Great job today! You've reviewed 2 cards across 2 unique words.")).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /back to dashboard/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /short dialogue/i }));
    expect(screen.getByRole('combobox')).toHaveDisplayValue('tenure');
    fireEvent.click(screen.getByRole('button', { name: /back to summary/i }));
    expect(screen.getByText('All cards have been studied!')).toBeVisible();
    expect(DictionaryService.reviewCard2Button).toHaveBeenCalledTimes(2);
  });

  it('disables progress animation for prefers-reduced-motion', () => {
    const cssContent = fs.readFileSync(path.resolve(__dirname, 'Flashcards.module.css'), 'utf-8');
    expect(cssContent).toMatch(/prefers-reduced-motion:\s*reduce/);
  });

  it('measures responseTimeMs from card appearance until answer reveal (not post-reveal reading time)', async () => {
    let fakeNow = 100000;
    const dateNowSpy = jest.spyOn(Date, 'now').mockImplementation(() => fakeNow);

    try {
      renderComponent();
      await screen.findByRole('heading', { level: 1, name: 'tenure' });

      // User thinks for 4,500ms before flipping the card
      fakeNow += 4500;
      fireEvent.click(screen.getByText(/show answer/i));

      // User confirms the translation on the back and clicks Good 700ms later
      fakeNow += 700;
      fireEvent.keyDown(window, { key: '2' });

      await waitFor(() => {
        expect(DictionaryService.reviewCard2Button).toHaveBeenCalledWith(101, 'remember', 4500, expect.objectContaining({ reviewId: expect.any(String), expectedReviews: expect.any(Number) }));
      });
    } finally {
      dateNowSpy.mockRestore();
    }
  });

  it('compensates recall latency for long phrases/contexts (> 60 chars) so reading time does not penalize FSRS grade', async () => {
    let fakeNow = 200000;
    const dateNowSpy = jest.spyOn(Date, 'now').mockImplementation(() => fakeNow);

    (DictionaryService.fetchSRSToday as jest.Mock).mockResolvedValueOnce({
      cards: [
        {
          ...mockCards[0],
          id: 501,
          highlightedText: 'burn the midnight oil',
          // 21 chars word + 119 chars context = 140 chars (80 chars above 60-char baseline -> 80 * 25ms = 2000ms reading allowance)
          context: 'When the deadline approached, the entire engineering team had to burn the midnight oil to ship the release on schedule.',
        },
      ],
      totalDictionarySize: 1,
    });

    try {
      renderComponent();
      await screen.findByRole('heading', { level: 1, name: 'burn the midnight oil' });

      // User takes 4,500ms total to read the 140-char card and recall the idiom
      fakeNow += 4500;
      fireEvent.click(screen.getByText(/show answer/i));

      fakeNow += 600;
      fireEvent.keyDown(window, { key: '2' });

      await waitFor(() => {
        // 4500ms - 2000ms reading allowance = 2500ms (< 3000ms -> EASY)
        expect(DictionaryService.reviewCard2Button).toHaveBeenCalledWith(501, 'remember', 2500, expect.objectContaining({ reviewId: expect.any(String), expectedReviews: expect.any(Number) }));
      });
    } finally {
      dateNowSpy.mockRestore();
    }
  });

  it('preserves cards rated "Again" when the user reloads or returns later the same day', async () => {
    const { unmount } = renderComponent();
    await screen.findByRole('heading', { level: 1, name: 'tenure' });

    // Rate card 101 ('tenure') as "Again" -> moves to end of session queue, backend marks last_reviewed = today
    fireEvent.click(screen.getByText(/show answer/i));
    fireEvent.keyDown(window, { key: '1' });

    await screen.findByRole('heading', { level: 1, name: 'serendipity' });

    // On same-tab return, the daily deck excludes 101 but its receipt remains current.
    unmount();
    (DictionaryService.fetchReviewRepeat as jest.Mock).mockResolvedValueOnce({ ...mockCards[0], totalReviews: 1 });
    (DictionaryService.fetchSRSToday as jest.Mock).mockResolvedValueOnce({
      cards: [mockCards[1]],
      totalDictionarySize: 2,
    });

    renderComponent();
    await screen.findByRole('heading', { level: 1, name: 'serendipity' });

    // Finish card 102 ('serendipity') with "Good"
    fireEvent.click(screen.getByText(/show answer/i));
    fireEvent.keyDown(window, { key: '2' });

    // Card 101 ('tenure') rated "Again" earlier today MUST still be in the session queue!
    expect(await screen.findByRole('heading', { level: 1, name: 'tenure' })).toBeInTheDocument();
  });

  describe('session filters', () => {
    it('blocks stale cards on load failure and retries the selected filter', async () => {
      renderComponent();
      await screen.findByRole('heading', {name:'tenure'});
      (DictionaryService.fetchSRSToday as jest.Mock).mockRejectedValueOnce(new Error('offline'));
      fireEvent.click(screen.getByRole('button', {name:'Phrases'}));
      expect(await screen.findByRole('alert')).toHaveTextContent('Check your connection');
      expect(screen.queryByRole('heading', {name:'tenure'})).toBeNull();
      fireEvent.click(screen.getByRole('button', {name:'Retry'}));
      await screen.findByRole('heading', {name:'tenure'});
      expect(DictionaryService.fetchSRSToday).toHaveBeenLastCalledWith(expect.objectContaining({kind:'phrases'}));
    });

    it('fetches filtered cards when switching kind to Phrases and resets back to daily queue', async () => {
      renderComponent();
      await screen.findByRole('heading', { level: 1, name: 'tenure' });

      (DictionaryService.fetchSRSToday as jest.Mock).mockResolvedValueOnce({
        cards: [],
        totalDictionarySize: 2,
      });

      const phrasesBtn = screen.getByRole('button', { name: 'Phrases' });
      fireEvent.click(phrasesBtn);

      await waitFor(() => {
        expect(DictionaryService.fetchSRSToday).toHaveBeenCalledWith({
          resource: '',
          category: '',
          kind: 'phrases',
        });
      });

      expect(await screen.findByText(/No cards match this filter/i)).toBeInTheDocument();

      (DictionaryService.fetchSRSToday as jest.Mock).mockResolvedValueOnce({
        cards: mockCards,
        totalDictionarySize: 2,
      });

      fireEvent.click(screen.getByRole('button', { name: /Reset filters/i }));

      await waitFor(() => {
        expect(screen.getByRole('heading', { level: 1, name: 'tenure' })).toBeInTheDocument();
      });
    });

    it('renders source and category selectors when metadata is available and filters by source', async () => {
      (DictionaryService as any).fetchDictionaryResources = jest.fn().mockResolvedValue([
        { resourceName: 'Movie 1' },
        { resourceName: 'Movie 2' },
      ]);
      (DictionaryService as any).fetchDictionaryCategories = jest.fn().mockResolvedValue([
        { categoryName: 'Idioms', numberOfWords: 4 },
      ]);

      try {
        renderComponent();
        await screen.findByRole('heading', { level: 1, name: 'tenure' });

        const sourceSelect = await screen.findByLabelText(/Filter by source/i);
        expect(sourceSelect).toBeInTheDocument();
        expect(screen.getByLabelText(/Filter by category/i)).toBeInTheDocument();

        (DictionaryService.fetchSRSToday as jest.Mock).mockResolvedValueOnce({
          cards: [mockCards[1]],
          totalDictionarySize: 2,
        });

        fireEvent.change(sourceSelect, { target: { value: 'Movie 2' } });

        await waitFor(() => {
          expect(DictionaryService.fetchSRSToday).toHaveBeenCalledWith({
            resource: 'Movie 2',
            category: '',
            kind: 'all',
          });
        });

        expect(await screen.findByRole('heading', { level: 1, name: 'serendipity' })).toBeInTheDocument();
      } finally {
        delete (DictionaryService as any).fetchDictionaryResources;
        delete (DictionaryService as any).fetchDictionaryCategories;
      }
    });

    it('insets the filterSelect dropdown chevron away from the pill edge', () => {
      const cssContent = fs.readFileSync(path.resolve(__dirname, 'Flashcards.module.css'), 'utf-8');
      const filterSelectMatch = cssContent.match(/\.filterSelect\s*\{([^}]*)\}/);
      expect(filterSelectMatch).not.toBeNull();
      const ruleBody = filterSelectMatch![1];
      expect(ruleBody).toMatch(/appearance:\s*none/);
      expect(ruleBody).toMatch(/background-image:\s*url\(/);
      expect(ruleBody).toMatch(/background-position:\s*right\s+12px\s+center/);
      expect(ruleBody).toMatch(/padding:\s*0\s+32px\s+0\s+14px/);
    });

    it('renders source selector from backend groupName resource shape and filters by it', async () => {
      (DictionaryService as any).fetchDictionaryResources = jest.fn().mockResolvedValue([
        { groupName: 'Breaking Bad S01E01', numberOfWords: 12 },
      ]);
      (DictionaryService as any).fetchDictionaryCategories = jest.fn().mockResolvedValue([]);

      try {
        renderComponent();
        await screen.findByRole('heading', { level: 1, name: 'tenure' });

        const sourceSelect = await screen.findByLabelText(/Filter by source/i);
        expect(sourceSelect).toBeInTheDocument();
        expect(screen.getByRole('option', { name: /Breaking Bad S01E01/i })).toHaveValue('Breaking Bad S01E01');

        (DictionaryService.fetchSRSToday as jest.Mock).mockResolvedValueOnce({
          cards: [mockCards[1]],
          totalDictionarySize: 1,
        });

        fireEvent.change(sourceSelect, { target: { value: 'Breaking Bad S01E01' } });

        await waitFor(() => {
          expect(DictionaryService.fetchSRSToday).toHaveBeenCalledWith({
            resource: 'Breaking Bad S01E01',
            category: '',
            kind: 'all',
          });
        });
      } finally {
        delete (DictionaryService as any).fetchDictionaryResources;
        delete (DictionaryService as any).fetchDictionaryCategories;
      }
    });
  });

  describe('2-Word Sentence mode', () => {
    it('always opens in Swipe cards mode even if sentence_pair was previously saved or used', async () => {
      localStorage.setItem('srs_study_mode', 'sentence_pair');

      const { unmount } = renderComponent();
      await screen.findByRole('heading', { level: 1, name: 'tenure' });

      expect(screen.getByRole('button', { name: /Swipe cards/i })).toHaveAttribute('aria-pressed', 'true');
      expect(screen.getByRole('button', { name: /2-Word Sentence/i })).toHaveAttribute('aria-pressed', 'false');
      expect(screen.queryByTestId('sentence-pair-workspace')).not.toBeInTheDocument();

      expect(screen.queryByRole('button', { name: /Voice Recall/i })).not.toBeInTheDocument();

      // Switch to 2-Word Sentence mode during the session
      fireEvent.click(screen.getByRole('button', { name: /2-Word Sentence/i }));
      expect(await screen.findByTestId('sentence-pair-workspace')).toBeInTheDocument();

      // Re-opening the learning page must default to Swipe cards again
      unmount();
      renderComponent();
      await screen.findByRole('heading', { level: 1, name: 'tenure' });
      expect(screen.getByRole('button', { name: /Swipe cards/i })).toHaveAttribute('aria-pressed', 'true');
      expect(screen.getByRole('button', { name: /2-Word Sentence/i })).toHaveAttribute('aria-pressed', 'false');
      expect(screen.queryByTestId('sentence-pair-workspace')).not.toBeInTheDocument();
    });

    it('switches to 2-Word Sentence mode, evaluates both words with AI, and returns to the untouched review queue', async () => {
      (DictionaryService.evaluateSentencePair as jest.Mock).mockResolvedValueOnce({
        is_correct: true,
        status: 'natural',
        feedback: 'Both words are used accurately!',
        improved_version: 'Getting tenure was pure serendipity.',
        missing_words: [],
        word_checks: [
          { word: 'tenure', used: true, accurate: true },
          { word: 'serendipity', used: true, accurate: true },
        ],
      });

      renderComponent();
      await screen.findByRole('heading', { level: 1, name: 'tenure' });

      // Switch to 2-Word Sentence mode
      fireEvent.click(screen.getByRole('button', { name: /2-Word Sentence/i }));

      expect(await screen.findByTestId('sentence-pair-workspace')).toBeInTheDocument();
      expect(screen.getByRole('heading', { level: 2, name: 'tenure' })).toBeInTheDocument();
      expect(screen.getByRole('heading', { level: 2, name: 'serendipity' })).toBeInTheDocument();

      // Typing '1' or '2' inside the sentence input must NOT trigger swipe hotkeys
      const input = screen.getByLabelText(/Write one sentence using both words/i);
      fireEvent.keyDown(input, { key: '1' });
      fireEvent.keyDown(input, { key: '2' });
      expect(DictionaryService.reviewCard2Button).not.toHaveBeenCalled();

      fireEvent.change(input, {
        target: { value: 'Getting tenure was pure serendipity.' },
      });
      fireEvent.click(screen.getByRole('button', { name: /Check with AI/i }));

      const nextPairBtn = await screen.findByRole('button', { name: /Next pair/i });
      fireEvent.click(nextPairBtn);

      await screen.findByRole('heading', { level: 1, name: 'tenure' });
      expect(DictionaryService.reviewCard2Button).not.toHaveBeenCalled();
      expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0');
    });
  });

  it('keeps the swipe workspace mounted without a full-screen flash while saving a swiped answer', async () => {
    let resolveReview!: (value: any) => void;
    (DictionaryService.reviewCard2Button as jest.Mock).mockImplementationOnce(
      () => new Promise(resolve => { resolveReview = resolve; })
    );

    renderComponent();
    await screen.findByRole('heading', { level: 1, name: 'tenure' });

    fireEvent.click(screen.getByText(/show answer/i));
    fireEvent.keyDown(window, { key: '2' });

    // While saving is in flight, progress bar and study mode switcher stay mounted (no full-screen unmount)
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Swipe cards/i })).toBeInTheDocument();
    expect(screen.queryByText(/Saving your answer/i)).not.toBeInTheDocument();
    expect(await screen.findByText(/Saving your answer/i)).toBeInTheDocument();

    resolveReview({ success: true, repeatInSession: false });
    expect(await screen.findByRole('heading', { level: 1, name: 'serendipity' })).toBeInTheDocument();
  });
});

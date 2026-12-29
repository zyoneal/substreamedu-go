import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { IntlProvider } from 'react-intl';
import { getLocaleMessages, HomeLocale } from '../../../locales/homeTranslations';
import { MemoryRouter } from 'react-router-dom';
import LearningPage from '../LearningPage';
import { AuthContext } from '../../../store/AuthContext';
import { GuestLimitService } from '../../../services/GuestLimitService';
import { DictionaryService } from '../../../services/DictionaryService';
import { buildGuestMiniDeck, loadGuestMiniSession, rateGuestCard } from '../utils/guestMiniSession';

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

const renderLearningPage = (isLoggedIn: boolean, locale: HomeLocale = 'en') =>
    render(
        <MemoryRouter initialEntries={['/review-demo']}>
            <AuthContext.Provider value={{ isLoggedIn, setIsLoggedIn: jest.fn(), authorities: [], setAuthorities: jest.fn() }}>
                <IntlProvider locale={locale} messages={getLocaleMessages(locale)}>
                    <LearningPage />
                </IntlProvider>
            </AuthContext.Provider>
        </MemoryRouter>,
    );

describe('P0-07 Guest local mini-session', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        localStorage.clear();
        sessionStorage.clear();
    });

    it('returns from a scene at zero seconds to the revealed guest answer', () => {
        GuestLimitService.setPendingSaveWord({
            highlightedText: 'hello', resourceName: 'Movie', context: 'Say hello.',
            translation: 'привет', returnUrl: '/videos', videoUrl: 'https://example.org/movie.mp4', timecode: 0,
        });
        renderLearningPage(false, 'ru');
        fireEvent.click(screen.getByRole('button', { name: 'Показать ответ' }));
        fireEvent.click(screen.getByRole('button', { name: /Повторить сцену.*0:00/ }));
        expect(screen.getByRole('dialog')).toHaveTextContent('Say hello.');
        fireEvent.click(screen.getByRole('button', { name: 'К карточке' }));
        expect(screen.getByText('привет')).toBeVisible();
        fireEvent.click(screen.getByRole('button', { name: 'Помню' }));
        expect(screen.queryByText(/Повторить сцену/)).toBeNull();
    });

    it('counts only recalled cards and exposes the current shortcut without changing button names', () => {
        renderLearningPage(false, 'ru');
        const progress = () => screen.getByRole('progressbar');
        expect(progress()).toHaveAttribute('aria-valuemax', '3');
        expect(screen.getByRole('button', { name: 'Показать ответ' })).toHaveAttribute('aria-keyshortcuts', 'Space Enter');
        fireEvent.keyDown(document.body, { key: ' ' });
        fireEvent.keyDown(document.body, { key: '1' });
        expect(progress()).toHaveAttribute('aria-valuenow', '0');
        fireEvent.keyDown(document.body, { key: ' ' });
        fireEvent.keyDown(document.body, { key: '2' });
        expect(progress()).toHaveAttribute('aria-valuetext', 'Вспомнили 1 из 3');
    });

    it('uses Ukrainian for all demo answers, completion and the saved translation', () => {
        renderLearningPage(false, 'uk');
        expect(screen.getByRole('status')).toHaveTextContent('Згадано 0 із 3');
        for (const answer of ['На сьогодні досить', 'стійкий, життєздатний', 'точка зору, погляд']) {
            fireEvent.click(screen.getByRole('button', { name: 'Показати відповідь' }));
            expect(screen.getByText(answer)).toBeVisible();
            fireEvent.click(screen.getByRole('button', { name: 'Пам’ятаю' }));
        }
        expect(screen.getByText('Практику завершено')).toBeVisible();
        fireEvent.click(screen.getByRole('button', { name: 'Зберегти в обліковому записі' }));
        expect(GuestLimitService.getPendingSaveWord()?.translation).toBe('На сьогодні досить');
    });

    it('resumes a previously Russian session in Ukrainian without losing the queue', () => {
        const state = loadGuestMiniSession(null);
        state.deck = state.deck.map(card => ({ ...card, translation: 'старый перевод' }));
        rateGuestCard(state, state.queueIds[0], 'remember');
        renderLearningPage(false, 'uk');
        expect(screen.getByRole('status')).toHaveTextContent('Згадано 1 із 3');
        fireEvent.click(screen.getByRole('button', { name: 'Показати відповідь' }));
        expect(screen.getByText('стійкий, життєздатний')).toBeVisible();
    });

    it('localizes a Ukrainian demo draft when reviewing and saving it in Russian', () => {
        const card = buildGuestMiniDeck()[0];
        GuestLimitService.setPendingSaveWord({
            highlightedText: card.word, resourceName: card.sourceLabel, context: card.context,
            translation: 'На сьогодні досить', definition: card.definition, returnUrl: '/learning',
        });
        renderLearningPage(false, 'ru');
        expect(screen.getByText('Ваша фраза')).toBeVisible();
        fireEvent.click(screen.getByRole('button', { name: 'Показать ответ' }));
        expect(screen.getByText('Закруглиться на сегодня')).toBeVisible();
        expect(screen.queryByText('На сьогодні досить')).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: 'Помню' }));
        fireEvent.click(screen.getByRole('button', { name: 'Сохранить в аккаунте' }));
        const draft = GuestLimitService.getPendingSaveWord();
        expect(draft?.translation).toBe('Закруглиться на сегодня');
        expect(loadGuestMiniSession(draft).recalledIds).toHaveLength(1);
    });

    it('preserves a translation from another scene even when the words match', () => {
        GuestLimitService.setPendingSaveWord({
            highlightedText: 'call it a day', resourceName: 'My film', context: 'Time to call it a day.',
            translation: 'На этом закончим', returnUrl: '/videos',
        });
        renderLearningPage(false, 'ru');
        fireEvent.click(screen.getByRole('button', { name: 'Показать ответ' }));
        expect(screen.getByText('На этом закончим')).toBeVisible();
    });

    it('puts a newly selected phrase first even when it matches a recalled demo card', () => {
        const state = loadGuestMiniSession(null);
        const card = state.deck[0];
        rateGuestCard(state, card.id, 'remember');
        const selected = loadGuestMiniSession({
            highlightedText: card.word, resourceName: 'yt:lesson', context: 'My new scene',
            translation: 'From my lesson', returnUrl: '/videos',
        });
        expect(selected.deck[0].isFromGuestSelection).toBe(true);
        expect(selected.deck[0].context).toBe('My new scene');
        expect(selected.queueIds[0]).toBe(selected.deck[0].id);
        rateGuestCard(selected, selected.queueIds[0], 'forgot');
        expect(loadGuestMiniSession(null).deck.some(item => item.isFromGuestSelection)).toBe(false);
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

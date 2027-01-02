import React from 'react';
import { act, render, screen, fireEvent, waitFor } from '@testing-library/react';
import { IntlProvider } from 'react-intl';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import SongSearchPlayer from './SongSearchPlayer';
import { LanguageContext } from '../LanguageContext';
import { EnhancedSongSearchService } from '../../services/EnhancedSongSearchService';
import * as englishMorphology from '../../utils/englishMorphology';

const MOCK_DICTIONARY_ITEMS = [
    {
        id: 1,
        resourceName: 'Test Song',
        highlightedText: 'hello',
        translatedText: 'привіт',
        context: 'Hello from the other side',
        definition: 'A greeting',
    },
];

jest.mock('../../hooks/useDictionary', () => ({
    useUserDictionaryItemsLight: () => ({ data: MOCK_DICTIONARY_ITEMS }),
    useSaveWord: () => ({
        mutate: jest.fn(),
        isPending: false,
    }),
}));

jest.mock('../../services/SubtitleService', () => ({
    SubtitleService: {
        getTranslationProd: jest.fn(),
    },
}));

jest.mock('../../services/EnhancedSongSearchService', () => ({
    EnhancedSongSearchService: {
        searchSongs: jest.fn().mockResolvedValue([]),
        getLyrics: jest.fn().mockResolvedValue(null),
    },
}));

const mockPlayer = { getDuration: jest.fn(() => 0), getCurrentTime: jest.fn(() => 0) };
jest.mock('react-youtube', () => ({
    __esModule: true,
    default: function MockYouTube({ videoId, title, onReady }: { videoId: string; title: string; onReady: (event: { target: unknown }) => void }) {
        // eslint-disable-next-line react-hooks/exhaustive-deps
        jest.requireActual('react').useEffect(() => { onReady({ target: mockPlayer }); }, []);
        return <div title={title} data-video={videoId} />;
    },
}));

jest.mock('../shared/TranslationPopover', () => ({
    TranslationPopover: () => null,
}));

const renderSongsPage = () => {
    const queryClient = new QueryClient({
        defaultOptions: {
            queries: { retry: false },
        },
    });

    return render(
        <QueryClientProvider client={queryClient}>
            <IntlProvider locale="en" messages={{}}>
                <LanguageContext.Provider
                    value={{
                        learningLanguage: 'en',
                        fluentLanguage: 'uk',
                        setLearningLanguage: jest.fn(),
                        setFluentLanguage: jest.fn(),
                        isPlayerActive: false,
                        setIsPlayerActive: jest.fn(),
                    }}
                >
                    <SongSearchPlayer />
                </LanguageContext.Provider>
            </IntlProvider>
        </QueryClientProvider>
    );
};

const mockSearch = EnhancedSongSearchService.searchSongs as jest.Mock;
const mockLyrics = EnhancedSongSearchService.getLyrics as jest.Mock;
const video = (id: string, title = 'Hello', artist = 'Adele') => ({ id, title, artist, audio: { youtubeUrl: `https://www.youtube.com/watch?v=${id}` } });
const search = (text: string) => {
    fireEvent.change(screen.getByPlaceholderText(/search for any song/i), { target: { value: text } });
    fireEvent.click(screen.getByRole('button', { name: /^search$/i }));
};

beforeAll(() => { window.scrollTo = jest.fn(); });

describe('SongSearchPlayer', () => {
    beforeEach(() => {
        mockSearch.mockReset().mockResolvedValue([]);
        mockLyrics.mockReset().mockResolvedValue(null);
        mockPlayer.getDuration.mockReturnValue(0);
        mockPlayer.getCurrentTime.mockReturnValue(0);
    });
    afterEach(() => {
        document.body.classList.remove('pixzen');
    });

    it('shows the songs of a level as keys and changes them with the level', async () => {
        renderSongsPage();

        expect(screen.getByRole('heading', { name: /learn from songs/i })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Play Happy by Pharrell Williams' })).toBeEnabled();
        const tab = screen.getByRole('tab', { name: 'Songs for level B2' });
        expect(tab).toHaveAttribute('aria-selected', 'false');
        fireEvent.click(tab);
        expect(tab).toHaveAttribute('aria-selected', 'true');
        expect(await screen.findByRole('button', { name: 'Play Clocks by Coldplay' })).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: /play happy/i })).not.toBeInTheDocument();
    });

    it('walks through the keys with the arrows', () => {
        renderSongsPage();
        const first = screen.getByRole('button', { name: /play happy/i });
        first.focus();
        fireEvent.keyDown(first, { key: 'ArrowRight' });
        expect(screen.getByRole('button', { name: /play roar/i })).toHaveFocus();
        fireEvent.keyDown(document.activeElement!, { key: 'End' });
        expect(screen.getByRole('button', { name: /play cheerleader/i })).toHaveFocus();
    });

    it('clears the search field', () => {
        renderSongsPage();
        const input = screen.getByPlaceholderText(/search for any song/i) as HTMLInputElement;
        fireEvent.change(input, { target: { value: 'Radiohead' } });
        fireEvent.click(screen.getByRole('button', { name: /clear search query/i }));
        expect(input.value).toBe('');
    });

    it('opens a song of a level at once, with its other versions one press away', async () => {
        mockSearch.mockResolvedValue([video('aaaaaaaaaaa', 'Roar (Official)', 'Katy Perry'), video('bbbbbbbbbbb', 'Roar (Live)', 'Katy Perry')]);
        mockLyrics.mockResolvedValue({ text: 'Some words', source: 'x' });
        renderSongsPage();
        fireEvent.click(screen.getByRole('button', { name: 'Play Roar by Katy Perry' }));

        expect(await screen.findByRole('heading', { name: 'Roar' })).toBeInTheDocument();
        expect((await screen.findByTitle('YouTube player for Roar'))).toHaveAttribute('data-video', 'aaaaaaaaaaa');
        expect(await screen.findByText('Some words')).toBeInTheDocument();
        expect(mockLyrics).toHaveBeenCalledWith('Katy Perry', 'Roar', undefined);

        fireEvent.click(screen.getByRole('button', { name: 'Other versions' }));
        expect(await screen.findByRole('button', { name: 'Play Roar (Live) by Katy Perry' })).toBeInTheDocument();
    });

    it('ignores the answer for a song that was already left', async () => {
        let answer: (value: unknown) => void = () => undefined;
        mockSearch.mockResolvedValue([video('aaaaaaaaaaa')]);
        mockLyrics.mockReturnValueOnce(new Promise(resolve => { answer = resolve; }));
        renderSongsPage();
        search('Adele');
        fireEvent.click(await screen.findByRole('button', { name: 'Play Hello by Adele' }));
        fireEvent.click(await screen.findByRole('button', { name: 'Another song' }));
        await act(async () => { answer({ text: 'Late words', source: 'x' }); });
        expect(screen.getByRole('heading', { name: /learn from songs/i })).toBeInTheDocument();
        expect(screen.queryByText('Late words')).not.toBeInTheDocument();
    });

    it('returns to the songs and says so when the video cannot be found', async () => {
        mockSearch.mockRejectedValue(new Error('QUOTA_EXCEEDED'));
        // The lyrics service still thinks.
        mockLyrics.mockReturnValue(new Promise(() => undefined));
        renderSongsPage();
        fireEvent.click(screen.getByRole('button', { name: /play happy/i }));
        expect(await screen.findByText(/error searching for songs/i)).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /play happy/i })).toBeEnabled();
    });

    it('brings the keys back when the level is changed while a pressed key flies away', async () => {
        mockSearch.mockResolvedValue([video('aaaaaaaaaaa')]);
        renderSongsPage();
        fireEvent.click(screen.getByRole('button', { name: /play happy/i }));
        fireEvent.click(screen.getByRole('tab', { name: 'Songs for level A2' }));
        const key = await screen.findByRole('button', { name: 'Play Say by John Mayer' });
        await waitFor(() => expect(key).toBeEnabled());
        expect(screen.queryByRole('button', { name: 'Another song' })).not.toBeInTheDocument();
    });

    it('says when a song has no lyrics', async () => {
        mockSearch.mockResolvedValue([video('aaaaaaaaaaa')]);
        renderSongsPage();
        fireEvent.click(screen.getByRole('button', { name: /play happy/i }));
        expect(await screen.findByText(/couldn't find lyrics for "Happy"/i)).toBeInTheDocument();
    });

    it('says that lyrics failed to load instead of missing', async () => {
        mockSearch.mockResolvedValue([video('aaaaaaaaaaa')]);
        mockLyrics.mockRejectedValue(new Error('503'));
        renderSongsPage();
        fireEvent.click(screen.getByRole('button', { name: /play happy/i }));
        expect(await screen.findByText(/error loading song/i)).toBeInTheDocument();
        expect(screen.queryByText(/couldn't find lyrics/i)).not.toBeInTheDocument();
    });

    it('looks for the lyrics of a found song with the words of the visitor', async () => {
        mockSearch.mockResolvedValue([{ ...video('aaaaaaaaaaa'), searchQuery: 'adel hello' }]);
        renderSongsPage();
        search('adel hello');
        fireEvent.click(await screen.findByRole('button', { name: 'Play Hello by Adele' }));
        await waitFor(() => expect(mockLyrics).toHaveBeenCalledWith('Adele', 'Hello', 'adel hello'));
    });

    it('shows markup from a lyrics service as plain text', async () => {
        mockSearch.mockResolvedValue([video('aaaaaaaaaaa')]);
        mockLyrics.mockResolvedValue({ text: 'hello <img src=x onerror=alert(1)> & "you"', source: 'x' });
        const { container } = renderSongsPage();
        fireEvent.click(screen.getByRole('button', { name: /play happy/i }));
        await waitFor(() => expect(container.querySelector('.lyrics')).toHaveTextContent('hello <img src=x onerror=alert(1)> & "you"'));
        expect(container.querySelector('.lyrics img')).toBeNull();
        expect(container.querySelector('.highlightedText')).toHaveTextContent('hello');
    });

    it('shows dictionary tooltip on hover without re-running lyric highlighting or thrashing listeners on mousemove', async () => {
        (EnhancedSongSearchService.searchSongs as jest.Mock).mockResolvedValueOnce([
            {
                id: 'song-1',
                title: 'Hello',
                artist: 'Adele',
                lyrics: { text: 'Hello from the other side' },
                audio: { youtubeUrl: 'https://www.youtube.com/watch?v=YQHsXMglC9A' },
            },
        ]);

        const wordMatchSpy = jest.spyOn(englishMorphology, 'findAllDictionaryMatches');
        const { container } = renderSongsPage();

        search('Adele Hello');
        fireEvent.click(await screen.findByRole('button', { name: 'Play Hello by Adele' }));

        await waitFor(() => {
            expect(container.querySelector('.highlightedText')).toBeInTheDocument();
        });

        expect(screen.getByTitle('YouTube player for Hello')).toHaveAttribute('data-video', 'YQHsXMglC9A');

        const highlightedWord = container.querySelector('.highlightedText') as HTMLElement;
        expect(wordMatchSpy).toHaveBeenCalled();
        const addListenerSpy = jest.spyOn(document, 'addEventListener');
        wordMatchSpy.mockClear();
        addListenerSpy.mockClear();

        fireEvent.mouseOver(highlightedWord);
        expect(await screen.findByRole('tooltip')).toHaveTextContent('привіт');

        for (let i = 0; i < 15; i++) {
            fireEvent.mouseMove(highlightedWord);
        }

        // Hovering and moving the cursor over an underlined word must NOT recompute highlightText
        // or re-register document hover listeners.
        expect(wordMatchSpy).toHaveBeenCalledTimes(0);
        expect(addListenerSpy.mock.calls.filter(([evt]) => evt === 'mouseover' || evt === 'mousemove')).toHaveLength(0);

        fireEvent.mouseOut(highlightedWord);
        expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();

        wordMatchSpy.mockRestore();
        addListenerSpy.mockRestore();
    });

    describe('with the times of the lines', () => {
        const synced = [{ duration: 200, lines: [{ at: 5, text: 'First hello' }, { at: 9, text: '' }, { at: 10, text: 'Second line' }] }];
        const scroll = jest.fn();
        beforeEach(() => {
            scroll.mockReset();
            Element.prototype.scrollIntoView = scroll;
            mockSearch.mockResolvedValue([video('aaaaaaaaaaa')]);
            mockLyrics.mockResolvedValue({ text: 'Plain words', source: 'x', synced });
        });
        const open = () => {
            const page = renderSongsPage();
            fireEvent.click(screen.getByRole('button', { name: /play happy/i }));
            return page;
        };
        const sungLine = (container: HTMLElement) => container.querySelector('[aria-current="true"]');

        it('marks the line that is sung and follows it', async () => {
            mockPlayer.getDuration.mockReturnValue(201.4);
            const { container } = open();
            await waitFor(() => expect(container.querySelector('.lyrics')?.textContent).toBe('First hello\n\nSecond line'));
            expect(sungLine(container)).toBeNull();
            expect(container.querySelector('.highlightedText')).toHaveTextContent('hello');

            mockPlayer.getCurrentTime.mockReturnValue(6);
            await waitFor(() => expect(sungLine(container)).toHaveTextContent('First hello'));
            expect(scroll).toHaveBeenCalledTimes(1);
            mockPlayer.getCurrentTime.mockReturnValue(11);
            await waitFor(() => expect(sungLine(container)).toHaveTextContent('Second line'));
            expect(scroll).toHaveBeenCalledTimes(2);
        });

        it('leaves the page alone after the reader has scrolled away', async () => {
            mockPlayer.getDuration.mockReturnValue(200);
            mockPlayer.getCurrentTime.mockReturnValue(6);
            const { container } = open();
            await waitFor(() => expect(sungLine(container)).toHaveTextContent('First hello'));
            expect(scroll).toHaveBeenCalledTimes(1);
            jest.spyOn(sungLine(container)!, 'getBoundingClientRect').mockReturnValue({ top: -500, bottom: -460 } as DOMRect);
            fireEvent.wheel(window);
            fireEvent.scroll(window);
            mockPlayer.getCurrentTime.mockReturnValue(11);
            await waitFor(() => expect(sungLine(container)).toHaveTextContent('Second line'));
            expect(scroll).toHaveBeenCalledTimes(1);
        });

        it('keeps the plain words when the video is another recording', async () => {
            mockPlayer.getDuration.mockReturnValue(214);
            mockPlayer.getCurrentTime.mockReturnValue(6);
            const { container } = open();
            expect(await screen.findByText('Plain words')).toBeInTheDocument();
            expect(sungLine(container)).toBeNull();
        });
    });

    it('reports a failed search instead of an empty result', async () => {
        (EnhancedSongSearchService.searchSongs as jest.Mock).mockRejectedValueOnce(new Error('QUOTA_EXCEEDED'));
        renderSongsPage();

        search('Adele');

        expect(await screen.findByText(/error searching for songs/i)).toBeInTheDocument();
        expect(screen.queryByText(/no songs found/i)).not.toBeInTheDocument();
    });
});

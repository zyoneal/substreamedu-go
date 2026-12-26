import React from 'react';
import { act, render, screen, fireEvent, waitFor } from '@testing-library/react';
import { IntlProvider } from 'react-intl';
import { SentencePairWorkspace } from './SentencePairWorkspace';
import { DictionaryService } from '../../../services/DictionaryService';
import enMessages from '../../../locales/en.json';
import type { DictionaryItem } from '../hooks/useFlashcardsSession';


jest.mock('../../../services/DictionaryService', () => ({
    DictionaryService: {
        evaluateSentencePair: jest.fn(),
    },
}));

const pairCards: DictionaryItem[] = [
    {
        id: 201,
        resourceName: 'Film A',
        highlightedText: 'figurine',
        translatedText: 'фигурка',
        context: 'She placed the glass figurine on the shelf.',
        note: 'From scene 2',
        definition: 'small statue or model',
        imageUrl: null,
        transcription: 'ˌfɪɡjəˈriːn',
        repetitionLevel: 0,
        interval: 0,
        easeFactor: 2.5,
        nextRepetitionDate: '2026-12-04',
        cardType: 1,
    },
    {
        id: 202,
        resourceName: 'Film B',
        highlightedText: 'serendipity',
        translatedText: 'счастливая случайность',
        context: 'Finding this cafe was pure serendipity.',
        note: '',
        definition: 'valuable discovery by chance',
        imageUrl: null,
        transcription: 'ˌserənˈdɪpəti',
        repetitionLevel: 0,
        interval: 0,
        easeFactor: 2.5,
        nextRepetitionDate: '2026-12-04',
        cardType: 0,
    },
];

const renderWorkspace = (
    props: Partial<React.ComponentProps<typeof SentencePairWorkspace>> = {}
) => {
    const onCompletePair = jest.fn();
    const onPlayPronunciation = jest.fn();
    const onWordClick = jest.fn();

    const utils = render(
        <IntlProvider locale="en" messages={enMessages}>
            <SentencePairWorkspace
                cards={pairCards}
                learningLanguage="en"
                fluentLanguage="ru"
                playingItemId={null}
                onPlayPronunciation={onPlayPronunciation}
                onWordClick={onWordClick}
                onCompletePair={onCompletePair}
                {...props}
            />
        </IntlProvider>
    );

    return { ...utils, onCompletePair, onPlayPronunciation, onWordClick };
};

describe('SentencePairWorkspace', () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    it('shows both target words upfront and reveals meaning/context on hint toggle', () => {
        renderWorkspace();

        expect(screen.getByRole('heading', { level: 2, name: 'figurine' })).toBeInTheDocument();
        expect(screen.getByRole('heading', { level: 2, name: 'serendipity' })).toBeInTheDocument();

        // Hints start hidden
        expect(screen.queryByText(/small statue or model/i)).not.toBeInTheDocument();

        const hintButtons = screen.getAllByRole('button', { name: /show meaning/i });
        fireEvent.click(hintButtons[0]);

        expect(screen.getByRole('heading', { level: 2, name: 'фигурка' })).toBeInTheDocument();
        expect(screen.getByText('small statue or model')).toBeInTheDocument();
        expect(screen.getByText(/She placed the glass figurine on the shelf/i)).toBeInTheDocument();
    });

    it('evaluates sentence with AI, displays correction on error, and allows repeat later or rewrite', async () => {
        (DictionaryService.evaluateSentencePair as jest.Mock).mockResolvedValueOnce({
            is_correct: false,
            status: 'incorrect',
            feedback: 'Вы забыли использовать слово serendipity и пропустили артикль a.',
            improved_version: 'Finding that antique figurine was pure serendipity.',
            missing_words: ['serendipity'],
            word_checks: [
                { word: 'figurine', used: true, accurate: true },
                { word: 'serendipity', used: false, accurate: false },
            ],
        });

        const { onCompletePair } = renderWorkspace();

        const input = screen.getByLabelText(/Write one sentence using both words/i);
        fireEvent.change(input, { target: { value: 'I found antique figurine.' } });
        fireEvent.click(screen.getByRole('button', { name: /Check with AI/i }));

        await waitFor(() => {
            expect(DictionaryService.evaluateSentencePair).toHaveBeenCalledWith(
                [
                    {
                        word: 'figurine',
                        meaning: 'small statue or model (фигурка)',
                        context: 'She placed the glass figurine on the shelf.',
                    },
                    {
                        word: 'serendipity',
                        meaning: 'valuable discovery by chance (счастливая случайность)',
                        context: 'Finding this cafe was pure serendipity.',
                    },
                ],
                'I found antique figurine.',
                'en',
                'ru'
            );
        });

        expect(await screen.findByText(/Вы забыли использовать слово serendipity/i)).toBeInTheDocument();
        expect(screen.getByTestId('ai-correction-box')).toHaveTextContent(
            'Finding that antique figurine was pure serendipity.'
        );
        expect(screen.getByRole('button', { name: /Edit & re-check/i })).toBeInTheDocument();

        // User chooses Repeat later -> grades both cards as 'again'
        fireEvent.click(screen.getByRole('button', { name: /Repeat later/i }));
        expect(onCompletePair).toHaveBeenCalledWith([201, 202], 'again', expect.any(Number));
    });

    it('advances pair with FSRS good rating when AI approves the sentence', async () => {
        (DictionaryService.evaluateSentencePair as jest.Mock).mockResolvedValueOnce({
            is_correct: true,
            status: 'native',
            feedback: 'Great natural sentence!',
            improved_version: 'Finding that antique figurine was pure serendipity.',
            missing_words: [],
            word_checks: [
                { word: 'figurine', used: true, accurate: true },
                { word: 'serendipity', used: true, accurate: true },
            ],
        });

        const { onCompletePair } = renderWorkspace();

        const input = screen.getByLabelText(/Write one sentence using both words/i);
        fireEvent.change(input, {
            target: { value: 'Finding that antique figurine was pure serendipity.' },
        });
        fireEvent.click(screen.getByRole('button', { name: /Check with AI/i }));

        const nextBtn = await screen.findByRole('button', { name: /Next pair/i });
        fireEvent.click(nextBtn);

        expect(onCompletePair).toHaveBeenCalledWith([201, 202], 'good', expect.any(Number));
    });

    const verdict = { is_correct: false, status: 'incorrect', feedback: 'Add the article.', word_checks: [
        { word: 'figurine', used: true, accurate: true },
        { word: 'serendipity', used: true, accurate: false },
    ] };
    const write = (value: string) => fireEvent.change(screen.getByLabelText(/Write one sentence using both words/i), { target: { value } });

    it('asks to correct the sentence first and offers a new check once it is changed', async () => {
        const evaluate = (DictionaryService.evaluateSentencePair as jest.Mock).mockResolvedValue(verdict);
        renderWorkspace();
        write('Figurine was serendipity');
        fireEvent.click(screen.getByRole('button', { name: /Check with AI/i }));
        fireEvent.click(await screen.findByRole('button', { name: /Edit & re-check/i }));
        expect(screen.getByLabelText(/Write one sentence using both words/i)).toHaveFocus();
        expect(screen.getByTestId('pair-card-2')).toHaveTextContent('check usage');
        write('The figurine was pure serendipity');
        expect(screen.getByTestId('pair-card-2')).toHaveTextContent('Included');
        fireEvent.click(screen.getByRole('button', { name: /Re-check with AI/i }));
        await waitFor(() => expect(evaluate).toHaveBeenCalledTimes(2));
        await screen.findByRole('button', { name: /Edit & re-check/i });
    });

    it('starts the next pair clean and drops the late answer about the last one', async () => {
        let finish!: (value: unknown) => void;
        (DictionaryService.evaluateSentencePair as jest.Mock).mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
        const props = { learningLanguage: 'en', fluentLanguage: 'ru', playingItemId: null, onPlayPronunciation: jest.fn(), onWordClick: jest.fn(), onCompletePair: jest.fn() };
        const page = (cards: DictionaryItem[]) => <IntlProvider locale="en" messages={enMessages}><SentencePairWorkspace cards={cards} {...props} /></IntlProvider>;
        const { rerender } = render(page(pairCards));
        fireEvent.click(screen.getAllByRole('button', { name: /show meaning/i })[0]);
        write('Figurine was serendipity');
        fireEvent.click(screen.getByRole('button', { name: /Check with AI/i }));
        rerender(page([{ ...pairCards[0], id: 301, highlightedText: 'odd' }, { ...pairCards[1], id: 302, highlightedText: 'reluctant' }]));
        await act(async () => finish(verdict));
        expect(screen.getByRole('heading', { level: 2, name: 'odd' })).toBeInTheDocument();
        expect(screen.getByLabelText(/Write one sentence using both words/i)).toHaveValue('');
        expect(screen.queryByTestId('ai-eval-feedback')).not.toBeInTheDocument();
        expect(screen.getByRole('button', { name: /Check with AI/i })).toBeDisabled();
    });

    it('waits while the answer is being saved', () => {
        renderWorkspace({ pending: true });
        write('Figurine was serendipity');
        expect(screen.getByRole('button', { name: /Check with AI/i })).toBeDisabled();
        expect(screen.getByRole('button', { name: /Repeat later/i })).toBeDisabled();
    });
});

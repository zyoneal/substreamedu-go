import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { IntlProvider } from 'react-intl';
import { SentencePairWorkspace } from './SentencePairWorkspace';
import { DictionaryService } from '../../../services/DictionaryService';
import enMessages from '../../../locales/en.json';
import type { DictionaryItem } from '../hooks/useFlashcardsSession';

jest.mock('lucide-react/dist/esm/icons/volume-2', () => () => <span data-testid="icon-volume" />);
jest.mock('lucide-react/dist/esm/icons/eye', () => () => <span data-testid="icon-eye" />);
jest.mock('lucide-react/dist/esm/icons/eye-off', () => () => <span data-testid="icon-eye-off" />);
jest.mock('lucide-react/dist/esm/icons/sparkles', () => () => <span data-testid="icon-sparkles" />);
jest.mock('lucide-react/dist/esm/icons/check', () => () => <span data-testid="icon-check" />);
jest.mock('lucide-react/dist/esm/icons/x', () => () => <span data-testid="icon-x" />);
jest.mock('lucide-react/dist/esm/icons/arrow-right', () => () => <span data-testid="icon-arrow-right" />);
jest.mock('lucide-react/dist/esm/icons/rotate-ccw', () => () => <span data-testid="icon-rotate-ccw" />);
jest.mock('lucide-react/dist/esm/icons/alert-circle', () => () => <span data-testid="icon-alert-circle" />);
jest.mock('lucide-react/dist/esm/icons/pen-line', () => () => <span data-testid="icon-pen-line" />);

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

        expect(screen.getByText('small statue or model (фигурка)')).toBeInTheDocument();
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
});

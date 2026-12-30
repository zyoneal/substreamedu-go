import React from 'react';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { IntlProvider } from 'react-intl';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import BookReaderPage from './BookReaderPage';
import * as pagination from './utils/paginateBook';
import { BookStorage } from './services/bookStorage';
import { LanguageContext } from '../LanguageContext';
import enMessages from '../../locales/en.json';

jest.mock('lucide-react/dist/esm/icons/x', () => () => <span data-testid="icon-x" />);
jest.mock('lucide-react/dist/esm/icons/smartphone', () => () => <span data-testid="icon-smartphone" />);
jest.mock('lucide-react/dist/esm/icons/lightbulb', () => () => <span data-testid="icon-lightbulb" />);
jest.mock('lucide-react/dist/esm/icons/book-open', () => () => <span data-testid="icon-book-open" />);
jest.mock('lucide-react/dist/esm/icons/layers', () => () => <span data-testid="icon-layers" />);

jest.mock('../../services/SubtitleService', () => ({
    SubtitleService: {
        getTranslationProd: jest.fn().mockResolvedValue({
            translation: 'пустыня',
            definition: 'a barren area of land',
            transcription: 'ˈdɛzərt',
            imageUrl: '',
            examples: [],
            synonyms: []
        })
    }
}));

jest.mock('../../hooks/useDictionary', () => ({
    ...jest.requireActual('../../hooks/useDictionary'),
    useUserDictionaryItemsLight: () => ({
        data: [
            {
                id: 101,
                highlightedText: 'Sahara',
                translatedText: 'Сахара',
                definition: 'The largest hot desert'
            }
        ]
    })
}));

describe('BookReaderPage', () => {
    let queryClient: QueryClient;

    afterEach(() => { jest.restoreAllMocks(); });

    beforeEach(async () => {
        queryClient = new QueryClient({
            defaultOptions: {
                queries: { retry: false }
            }
        });
        await BookStorage.saveProgress({
            bookId: 'curated-the-little-prince',
            currentChapterId: 'ch-1',
            scrollPercentage: 33,
            lastReadAt: Date.now(),
            isCompleted: false
        });
    });

    const renderReader = (bookId = 'curated-the-little-prince') => {
        return render(
            <QueryClientProvider client={queryClient}>
                <LanguageContext.Provider value={{
                    learningLanguage: 'en',
                    setLearningLanguage: jest.fn(),
                    fluentLanguage: 'uk',
                    setFluentLanguage: jest.fn(),
                    isPlayerActive: false,
                    setIsPlayerActive: jest.fn()
                }}>
                    <IntlProvider locale="en" messages={enMessages}>
                        <MemoryRouter initialEntries={[`/books/${bookId}`]}>
                            <Routes>
                                <Route path="/books/:bookId" element={<BookReaderPage />} />
                            </Routes>
                        </MemoryRouter>
                    </IntlProvider>
                </LanguageContext.Provider>
            </QueryClientProvider>
        );
    };

    it('renders the book title, chapter title, and content paragraphs', async () => {
        renderReader();

        await waitFor(() => {
            expect(screen.getByText('The Little Prince')).toBeInTheDocument();
            expect(screen.getByRole('heading', { level: 2, name: /Chapter 1: The Sahara Desert/i })).toBeInTheDocument();
            expect(screen.getByText('aeroplane')).toBeInTheDocument();
            expect(screen.getByText('Sahara')).toBeInTheDocument();
        });
    });

    it('allows opening the table of contents and jumping to another chapter', async () => {
        renderReader();

        await waitFor(() => {
            expect(screen.getByText('The Little Prince')).toBeInTheDocument();
        });

        // Open Table of Contents drawer
        const chaptersBtn = screen.getByRole('button', { name: /Table of Contents/i });
        fireEvent.click(chaptersBtn);

        expect(screen.getByText('Table of Contents')).toBeInTheDocument();
        const ch2Btn = screen.getByText('Chapter 2: The Rose on the Asteroid');
        fireEvent.click(ch2Btn);

        // Content updates to Chapter 2
        await waitFor(() => {
            expect(screen.getByRole('heading', { level: 2, name: /Chapter 2: The Rose on the Asteroid/i })).toBeInTheDocument();
            expect(screen.getByText('sprouted')).toBeInTheDocument();
        });
    });

    it('navigates between chapters using Next and Previous buttons', async () => {
        renderReader();

        await waitFor(() => {
            expect(screen.getByText('The Little Prince')).toBeInTheDocument();
        });

        const nextBtn = screen.getByRole('button', { name: /Next Chapter/i });
        fireEvent.click(nextBtn);

        await waitFor(() => {
            expect(screen.getByRole('heading', { level: 2, name: /Chapter 2: The Rose on the Asteroid/i })).toBeInTheDocument();
        });

        const prevBtn = screen.getByRole('button', { name: /Previous Chapter/i });
        fireEvent.click(prevBtn);

        await waitFor(() => {
            expect(screen.getByRole('heading', { level: 2, name: /Chapter 1: The Sahara Desert/i })).toBeInTheDocument();
        });
    });

    it('shows floating tooltip above underlined dictionary words on hover and hides on leave', async () => {
        renderReader();

        await waitFor(() => {
            expect(screen.getByText('Sahara')).toBeInTheDocument();
        });

        const saharaWord = screen.getByText('Sahara');
        expect(saharaWord.classList.contains('highlightedText')).toBe(true);

        // Hover over underlined word
        fireEvent.mouseEnter(saharaWord);

        expect(await screen.findByRole('tooltip')).toHaveTextContent('Сахара');

        // Mouse leave hides tooltip
        fireEvent.mouseLeave(saharaWord);
        expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
    });

    it('records progress on initial load and marks isCompleted only upon clicking Finish Book on the last chapter', async () => {
        const saveSpy = jest.spyOn(BookStorage, 'saveProgress');
        renderReader();

        await waitFor(() => {
            expect(screen.getByText('The Little Prince')).toBeInTheDocument();
            expect(saveSpy).toHaveBeenCalledWith(
                expect.objectContaining({
                    bookId: 'curated-the-little-prince',
                    currentChapterId: 'ch-1',
                    isCompleted: false,
                })
            );
        });

        // Navigate to last chapter (Chapter 3)
        const chaptersBtn = screen.getByRole('button', { name: /Table of Contents/i });
        fireEvent.click(chaptersBtn);
        const ch3Btn = screen.getByText('Chapter 3: The Secret of the Fox');
        fireEvent.click(ch3Btn);

        await waitFor(() => {
            expect(screen.getByRole('heading', { level: 2, name: /Chapter 3: The Secret of the Fox/i })).toBeInTheDocument();
        });

        // Upon entering last chapter, it must NOT be prematurely completed
        expect(saveSpy).toHaveBeenLastCalledWith(
            expect.objectContaining({
                currentChapterId: 'ch-3',
                isCompleted: false,
            })
        );

        // Click Finish Book button
        const finishBtn = screen.getByRole('button', { name: /Finish Book/i });
        fireEvent.click(finishBtn);

        expect(saveSpy).toHaveBeenLastCalledWith(
            expect.objectContaining({
                currentChapterId: 'ch-3',
                isCompleted: true,
                scrollPercentage: 100,
            })
        );
    });

    it('shows the bookmark percentage in the reader and keeps it until the page changes', async () => {
        renderReader();
        expect(await screen.findByText(/Chapter 1 of 3 \(33%\)/)).toBeInTheDocument();
        expect((await BookStorage.getProgress('curated-the-little-prince'))?.scrollPercentage).toBe(33);
    });

    it('reopens a finished book on its cover without losing its completion until actually reading', async () => {
        const id = 'curated-dracula';
        await BookStorage.saveProgress({ bookId: id, currentChapterId: 'ch-3', lastReadAt: 123, scrollPercentage: 100, isCompleted: true });
        renderReader(id);
        await screen.findByLabelText(/Click or drag corner to open/i);
        expect(await BookStorage.getProgress(id)).toMatchObject({ scrollPercentage: 100, isCompleted: true, lastReadAt: 123 });
        fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
        await waitFor(async () => expect(await BookStorage.getProgress(id)).toMatchObject({ currentChapterId: 'ch-1', isCompleted: false }));
    });

    it('opens a fresh unread book on the front cover and flips open into Chapter 1', async () => {
        renderReader('curated-aesops-fables');

        await waitFor(() => {
            expect(screen.getByTestId('page-flip-book')).toBeInTheDocument();
            expect(screen.getByLabelText(/Click or drag corner to open/i)).toBeInTheDocument();
        });

        expect(await BookStorage.getProgress('curated-aesops-fables')).toBeNull();
        const nextPageBtn = screen.getByRole('button', { name: 'Next page' });
        fireEvent.click(nextPageBtn);

        await waitFor(() => {
            expect(
                screen.getByRole('heading', { level: 2, name: /The Tortoise and the Hare/i })
            ).toBeInTheDocument();
        });
    });

    it('does not tokenize hidden pages when rendering the first spread', async () => {
        const paginate = pagination.paginateBook;
        const read = jest.fn();
        const observe = jest.fn();
        jest.spyOn(pagination, 'paginateBook').mockImplementation((...args) => {
            const book = paginate(...args);
            const hidden = book.pages.find(page => page.kind === 'chapter-page' && page.chapterIndex === 2);
            if (hidden?.kind === 'chapter-page') {
                observe();
                const paragraphs = hidden.paragraphs;
                Object.defineProperty(hidden, 'paragraphs', { get: () => { read(); return paragraphs; } });
            }
            return book;
        });
        renderReader();
        expect(await screen.findByText('Sahara')).toBeInTheDocument();
        expect(observe).toHaveBeenCalled();
        expect(read).not.toHaveBeenCalled();
    });

    it('restores the last spread inside a long chapter', async () => {
        const id = 'long-book';
        await BookStorage.saveCustomBook({
            id, title: 'Trail', author: 'Author', level: 'A1', description: '',
            coverGradient: '', accentColor: '', totalWords: 3000, estimatedMinutes: 15,
            chapters: [{ id: 'trail', title: 'Trail', wordCount: 3000,
                content: 'The river crosses the forest.\n\n'.repeat(600) }]
        });
        const reader = renderReader(id);
        const next = await screen.findByRole('button', { name: 'Next page' });
        fireEvent.click(next);
        await screen.findByText(/Section 1 · 2\//);
        fireEvent.click(next);
        await screen.findByText(/Section 1 · 4\//);
        await waitFor(async () => {
            expect(await BookStorage.getProgress(id)).toMatchObject({ chapterPage: 3 });
        });
        const bookmark = await BookStorage.getProgress(id);
        expect(bookmark?.scrollPercentage).toBeGreaterThan(1);
        expect(bookmark?.scrollPercentage).toBeLessThan(50);
        expect(screen.getByText(new RegExp(`Chapter 1 of 1 .*${bookmark?.scrollPercentage}%`))).toBeInTheDocument();
        reader.unmount();
        renderReader(id);
        await screen.findByText(/Section 1 · 4\//);
    });
});

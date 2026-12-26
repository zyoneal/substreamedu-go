import React from 'react';
import { TextDecoder as NodeTextDecoder } from 'util';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { IntlProvider } from 'react-intl';
import { MemoryRouter, useLocation } from 'react-router-dom';
import BooksCatalogPage from './BooksCatalogPage';
import { BookStorage } from './services/bookStorage';
import enMessages from '../../locales/en.json';

const Address = () => <output data-testid="address">{useLocation().pathname}{useLocation().search}</output>;
const volumes = () => screen.queryAllByRole('button', { name: /, / }).filter(button => button.hasAttribute('data-book'));
const upload = (file: File) => fireEvent.change(screen.getByLabelText(/upload book/i, { selector: 'input' }), { target: { files: [file] } });
const story = (name = 'Story.txt', text = 'Once upon a time there was a story.') => {
    const file = new File(['x'], name, { type: 'text/plain' });
    file.arrayBuffer = async () => Uint8Array.from(Buffer.from(text)).buffer;
    return file;
};

describe('BooksCatalogPage', () => {
    beforeAll(() => { global.TextDecoder = NodeTextDecoder as typeof TextDecoder; });

    beforeEach(() => {
        jest.restoreAllMocks();
    });

    const renderComponent = (address = '/books') => {
        return render(
            <IntlProvider locale="en" messages={enMessages}>
                <MemoryRouter initialEntries={[address]}>
                    <BooksCatalogPage />
                    <Address />
                </MemoryRouter>
            </IntlProvider>
        );
    };

    it('puts every book on the shelf and turns the pressed one to the visitor', async () => {
        renderComponent();
        await waitFor(() => expect(volumes().length).toBeGreaterThan(5));
        expect(screen.getByRole('heading', { level: 1, name: 'Books' })).toBeInTheDocument();

        const dracula = screen.getByRole('button', { name: /^Dracula, / });
        expect(dracula).toHaveAttribute('aria-pressed', 'false');
        fireEvent.click(dracula);
        expect(dracula).toHaveAttribute('aria-pressed', 'true');
        expect(screen.getByRole('heading', { level: 2, name: 'Dracula' })).toBeInTheDocument();
        expect(screen.getByRole('link', { name: 'Read' })).toHaveAttribute('href', '/books/curated-dracula');
    });

    it('offers to go on with the book that is being read', async () => {
        jest.spyOn(BookStorage, 'getAllProgress').mockResolvedValueOnce({
            'curated-dracula': { bookId: 'curated-dracula', currentChapterId: 'ch-1', scrollPercentage: 33, lastReadAt: Date.now(), isCompleted: false },
        });
        renderComponent();
        expect(await screen.findByRole('heading', { level: 2, name: 'Dracula' })).toBeInTheDocument();
        expect(screen.getByText(/33% completed/)).toBeInTheDocument();
        expect(screen.getByRole('link', { name: 'Continue' })).toBeInTheDocument();
    });

    it('keeps the level in the address', async () => {
        renderComponent('/books?level=C1');
        await waitFor(() => expect(volumes().length).toBeGreaterThan(0));
        expect(screen.getByRole('button', { name: 'C1' })).toHaveAttribute('aria-pressed', 'true');
        expect(screen.queryByRole('button', { name: /^The Little Prince, / })).not.toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'A1' }));
        expect(screen.getByRole('button', { name: /^The Little Prince, / })).toBeInTheDocument();
        expect(screen.getByTestId('address')).toHaveTextContent('/books?level=A1');
    });

    it('finds a book and clears the search', async () => {
        renderComponent();
        const search = screen.getByPlaceholderText(/Search by title or author/i);
        fireEvent.change(search, { target: { value: 'Gatsby' } });
        await waitFor(() => expect(volumes()).toHaveLength(1));
        fireEvent.change(search, { target: { value: 'no such book' } });
        expect(screen.getByText(/No titles or authors match/)).toBeInTheDocument();
        fireEvent.click(screen.getAllByRole('button', { name: /clear search query/i })[0]);
        expect(volumes().length).toBeGreaterThan(5);
        expect(search).toHaveFocus();
    });

    it('walks along the shelf with the arrow keys', async () => {
        renderComponent();
        await waitFor(() => expect(volumes().length).toBeGreaterThan(5));
        const chosen = () => volumes().findIndex(button => button.getAttribute('aria-pressed') === 'true');
        fireEvent.keyDown(volumes()[chosen()], { key: 'Home' });
        expect(chosen()).toBe(0);
        fireEvent.keyDown(volumes()[0], { key: 'ArrowRight' });
        expect(chosen()).toBe(1);
        expect(volumes()[1]).toHaveFocus();
    });

    it('takes an uploaded book once, opens its shelf and deletes it only after a question', async () => {
        let finish: () => void = () => {};
        const save = jest.spyOn(BookStorage, 'saveCustomBook').mockImplementation(() => new Promise<void>(done => { finish = done; }));
        const erase = jest.spyOn(BookStorage, 'deleteCustomBook').mockResolvedValue(undefined);
        renderComponent();
        await waitFor(() => expect(volumes().length).toBeGreaterThan(5));
        upload(story());
        await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
        upload(story('Second.txt'));
        finish();
        expect(await screen.findByRole('heading', { level: 2, name: /Story/ })).toBeInTheDocument();
        expect(save).toHaveBeenCalledTimes(1);
        expect(screen.getByTestId('address')).toHaveTextContent('level=MY_BOOKS');

        fireEvent.click(screen.getByRole('button', { name: 'Delete book' }));
        expect(erase).not.toHaveBeenCalled();
        fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }));
        await waitFor(() => expect(erase).toHaveBeenCalledTimes(1));
        expect(await screen.findByText(/Put your first book here/)).toBeInTheDocument();
    });

    it('preserves the search on import failure and clears it after retry', async () => {
        const save = jest.spyOn(BookStorage, 'saveCustomBook')
            .mockRejectedValueOnce(new Error('Storage unavailable'))
            .mockResolvedValueOnce(undefined);
        renderComponent();
        const search = screen.getByPlaceholderText(/Search by title or author/i);
        fireEvent.change(search, { target: { value: 'Gatsby' } });
        upload(story());
        expect(await screen.findByRole('alert')).toHaveTextContent('Failed to parse book file.');
        expect(search).toHaveValue('Gatsby');
        upload(story());
        expect(await screen.findByRole('heading', { level: 2, name: /Story/ })).toBeInTheDocument();
        expect(save).toHaveBeenCalledTimes(2);
        expect(search).toHaveValue('');
        expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });

    it('says why a file is not taken', async () => {
        renderComponent();
        upload(new File(['x'], 'photo.png'));
        expect(await screen.findByRole('alert')).toHaveTextContent('Please upload an .epub or .txt file.');
        const save = jest.spyOn(BookStorage, 'saveCustomBook').mockRejectedValue(new Error('QuotaExceededError: internal words'));
        upload(new File(['not a zip'], 'broken.epub'));
        await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(/This EPUB file is damaged/));
        upload(story('empty.txt', ''));
        await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('There is no text in this file.'));
        expect(save).not.toHaveBeenCalled();
        upload(story());
        await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Failed to parse book file.'));
    });
});

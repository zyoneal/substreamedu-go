import React from 'react';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { IntlProvider } from 'react-intl';
import { MemoryRouter } from 'react-router-dom';
import SubtitlesPage from './SubtitlesPage';
import { SubtitleService } from '../../services/SubtitleService';
import { AuthService } from '../../services/AuthService';

jest.mock('../../services/SubtitleService', () => ({
    SubtitleService: {
        fetchAllSubtitles: jest.fn(),
        uploadSubtitles: jest.fn(),
        deleteSubtitlesByName: jest.fn(),
    },
}));

jest.mock('../../services/AuthService', () => ({
    AuthService: {
        getUserEmail: jest.fn(),
    },
}));

const FILES = ['Inception_2010.srt', 'Interstellar_2014.vtt', 'Up.srt'].map(name => ({ name }));
const service = SubtitleService as jest.Mocked<typeof SubtitleService>;

const renderPage = (files: unknown = FILES, email: string | null = 'learner@example.com') => {
    (AuthService.getUserEmail as jest.Mock).mockReturnValue(email);
    service.fetchAllSubtitles.mockResolvedValue(files as never);
    return render(
        <MemoryRouter>
            <IntlProvider locale="en" messages={{}}><SubtitlesPage /></IntlProvider>
        </MemoryRouter>
    );
};
const side = (name: string) => screen.getByRole('button', { name });
const upload = (name: string) => fireEvent.change(screen.getByLabelText('Upload subtitles', { selector: 'input' }), { target: { files: [new File(['1'], name)] } });

describe('SubtitlesPage', () => {
    beforeEach(() => { jest.resetAllMocks(); });

    it('turns the drum to the pressed file and opens the one in front', async () => {
        renderPage();
        expect(await screen.findByRole('button', { name: 'Inception_2010.srt' })).toHaveAttribute('aria-pressed', 'true');
        expect(screen.getByText('3 files')).toBeInTheDocument();
        fireEvent.click(side('Interstellar_2014.vtt'));
        expect(side('Interstellar_2014.vtt')).toHaveAttribute('aria-pressed', 'true');
        expect(screen.getByRole('link', { name: 'Read' })).toHaveAttribute('href', '/subtitles/Interstellar_2014.vtt');
        fireEvent.keyDown(side('Interstellar_2014.vtt'), { key: 'ArrowDown' });
        expect(side('Up.srt')).toHaveAttribute('aria-pressed', 'true');
        expect(screen.getByRole('button', { name: 'Next file' })).toBeDisabled();
    });

    it('finds a file, says when there is none and clears the search', async () => {
        renderPage();
        await screen.findByText('3 files');
        const search = screen.getByPlaceholderText(/search subtitle by name/i);
        fireEvent.change(search, { target: { value: 'inter' } });
        expect(screen.getByText('1 file')).toBeInTheDocument();
        fireEvent.change(search, { target: { value: 'zzz' } });
        expect(screen.getByText('No results for “zzz”')).toBeInTheDocument();
        fireEvent.click(screen.getAllByRole('button', { name: /clear search query/i })[0]);
        expect(screen.getByText('3 files')).toBeInTheDocument();
        expect(search).toHaveFocus();
    });

    it('deletes a file only after a question, and only once', async () => {
        renderPage();
        await screen.findByText('3 files');
        let finish: () => void = () => {};
        service.deleteSubtitlesByName.mockImplementation(() => new Promise<never>(done => { finish = done as () => void; }));
        fireEvent.click(screen.getByRole('button', { name: 'Delete Inception_2010.srt' }));
        expect(service.deleteSubtitlesByName).not.toHaveBeenCalled();
        fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }));
        expect(service.deleteSubtitlesByName).toHaveBeenCalledWith('Inception_2010.srt');
        expect(screen.getByRole('button', { name: 'Delete Inception_2010.srt' })).toBeDisabled();
        finish();
        await screen.findByText('2 files');
        expect(side('Interstellar_2014.vtt')).toHaveAttribute('aria-pressed', 'true');
    });

    it('keeps the file when it could not be deleted', async () => {
        renderPage();
        await screen.findByText('3 files');
        service.deleteSubtitlesByName.mockRejectedValue(new Error('no'));
        fireEvent.click(screen.getByRole('button', { name: 'Delete Inception_2010.srt' }));
        fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }));
        expect(await screen.findByRole('alert')).toHaveTextContent('Could not delete subtitles');
        expect(screen.getByText('3 files')).toBeInTheDocument();
    });

    it('sends a file once and shows it in front', async () => {
        renderPage();
        await screen.findByText('3 files');
        const search = screen.getByPlaceholderText(/search subtitle by name/i);
        fireEvent.change(search, { target: { value: 'Inception' } });
        const input = screen.getByLabelText('Upload subtitles', { selector: 'input' });
        const open = jest.fn();
        input.addEventListener('click', open);
        fireEvent.click(screen.getByRole('button', { name: /upload subtitles/i }));
        expect(open).toHaveBeenCalledTimes(1);
        let finish: () => void = () => {};
        service.uploadSubtitles.mockImplementation(() => new Promise<never>(done => { finish = done as () => void; }));
        service.fetchAllSubtitles.mockResolvedValue([...FILES, { name: 'New.srt' }]);
        upload('New.srt');
        upload('New.srt');
        expect(service.uploadSubtitles).toHaveBeenCalledTimes(1);
        finish();
        await screen.findByText('4 files');
        expect(screen.getByPlaceholderText(/search subtitle by name/i)).toHaveValue('');
        expect(service.uploadSubtitles.mock.calls[0][0].get('file')).toMatchObject({ name: 'New.srt' });
        expect(side('New.srt')).toHaveAttribute('aria-pressed', 'true');
    });

    it('shows that a file is being sent even when the search has found nothing', async () => {
        renderPage();
        await screen.findByText('3 files');
        fireEvent.change(screen.getByPlaceholderText(/search subtitle by name/i), { target: { value: 'zzz' } });
        service.uploadSubtitles.mockImplementation(() => new Promise<never>(() => {}));
        upload('New.srt');
        expect(screen.getByRole('status')).toHaveTextContent('Sending the file…');
        // Not on the drum: it turns, and the words go out of sight with it.
        expect(within(screen.getByRole('list', { name: 'Subtitle files' })).queryByText('Sending the file…')).not.toBeInTheDocument();
        expect(screen.queryByText('No results for “zzz”')).not.toBeInTheDocument();
    });

    it('does not send a file with a name the server refuses', async () => {
        renderPage();
        await screen.findByText('3 files');
        upload('мой фильм.srt');
        expect(screen.getByRole('alert')).toHaveTextContent('Invalid file name');
        expect(service.uploadSubtitles).not.toHaveBeenCalled();
    });

    it('asks for no files of a guest and offers to upload the first one', async () => {
        renderPage(FILES, null);
        expect(await screen.findByText('No subtitles yet')).toBeInTheDocument();
        expect(service.fetchAllSubtitles).not.toHaveBeenCalled();
    });

    it('can load the list again after a failure', async () => {
        service.fetchAllSubtitles.mockRejectedValueOnce(new Error('no'));
        renderPage();
        fireEvent.click(await screen.findByRole('button', { name: 'Load again' }));
        expect(await screen.findByText('3 files')).toBeInTheDocument();
    });
});

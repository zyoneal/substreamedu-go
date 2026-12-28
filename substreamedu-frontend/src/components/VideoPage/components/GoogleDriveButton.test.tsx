import React, { useState } from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { IntlProvider } from 'react-intl';
import { GoogleDriveButton } from './GoogleDriveButton';
import { GoogleDriveService } from '../../../services/GoogleDriveService';
import enMessages from '../../../locales/en.json';


describe('GoogleDriveService', () => {
    describe('extractFileId', () => {
        it('extracts file ID from standard /file/d/ URL', () => {
            const url = 'https://drive.google.com/file/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs/view?usp=sharing';
            expect(GoogleDriveService.extractFileId(url)).toBe('1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs');
        });

        it('extracts file ID from /open?id= URL', () => {
            const url = 'https://drive.google.com/open?id=1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs';
            expect(GoogleDriveService.extractFileId(url)).toBe('1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs');
        });

        it('extracts file ID from /uc?id= URL', () => {
            const url = 'https://drive.google.com/uc?id=1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs&export=download';
            expect(GoogleDriveService.extractFileId(url)).toBe('1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs');
        });

        it('accepts raw 33-char alphanumeric Google Drive ID', () => {
            const id = '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs';
            expect(GoogleDriveService.extractFileId(id)).toBe('1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs');
        });

        it('returns null for non-Google Drive URLs', () => {
            expect(GoogleDriveService.extractFileId('https://youtube.com/watch?v=12345')).toBeNull();
            expect(GoogleDriveService.extractFileId('not-a-url')).toBeNull();
        });
    });

    describe('getStreamingUrl', () => {
        it('does not produce a broken &key= URL when API_KEY is empty', () => {
            const url = GoogleDriveService.getStreamingUrl('1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs');
            expect(url).not.toContain('&key=');
            expect(url).toContain('1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs');
        });
    });
});

describe('GoogleDriveButton Component', () => {
    const Form = ({ onFileSelected }: { onFileSelected: (id: string, name: string) => void }) => {
        const [title, setTitle] = useState('');
        const [link, setLink] = useState('');
        return <GoogleDriveButton link={link} onLinkChange={setLink} onFileSelected={onFileSelected} title={title} onTitleChange={setTitle} />;
    };
    const renderComponent = (onFileSelected = jest.fn()) => {
        return render(
            <IntlProvider locale="en" messages={enMessages}>
                <Form onFileSelected={onFileSelected} />
            </IntlProvider>
        );
    };

    beforeEach(() => {
        jest.clearAllMocks();
    });

    it('renders the Google Drive input and load button', () => {
        renderComponent();
        expect(screen.getByRole('textbox', { name: /Google Drive video link/i })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /load video/i })).toBeInTheDocument();
    });

    it('handles direct Google Drive link input and invokes onFileSelected', async () => {
        const onFileSelected = jest.fn();
        renderComponent(onFileSelected);

        const input = screen.getByRole('textbox', { name: /Google Drive video link/i });
        const loadButton = screen.getByRole('button', { name: /load video/i });

        fireEvent.change(input, {
            target: { value: 'https://drive.google.com/file/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs/view' },
        });
        fireEvent.click(loadButton);

        await waitFor(() => {
            expect(onFileSelected).toHaveBeenCalledWith(
                '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs',
                'Google Drive Video'
            );
        });
    });

    it('allows entering a custom movie/series title and passes it to onFileSelected', async () => {
        const onFileSelected = jest.fn();
        renderComponent(onFileSelected);

        const linkInput = screen.getByRole('textbox', { name: /Google Drive video link/i });
        const titleInput = screen.getByRole('textbox', { name: /movie or series title/i });
        const loadButton = screen.getByRole('button', { name: /load video/i });

        fireEvent.change(linkInput, {
            target: { value: 'https://drive.google.com/file/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs/view' },
        });
        fireEvent.change(titleInput, {
            target: { value: 'Inception 2010' },
        });
        fireEvent.click(loadButton);

        await waitFor(() => {
            expect(onFileSelected).toHaveBeenCalledWith(
                '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs',
                'Inception 2010'
            );
        });
    });

    it('submits the form from the title field', async () => {
        const onFileSelected = jest.fn();
        renderComponent(onFileSelected);

        const linkInput = screen.getByRole('textbox', { name: /Google Drive video link/i });
        const titleInput = screen.getByRole('textbox', { name: /movie or series title/i });

        fireEvent.change(linkInput, {
            target: { value: 'https://drive.google.com/file/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs/view' },
        });
        fireEvent.change(titleInput, {
            target: { value: 'Breaking Bad S01E01' },
        });
        fireEvent.submit(titleInput);

        await waitFor(() => {
            expect(onFileSelected).toHaveBeenCalledWith(
                '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs',
                'Breaking Bad S01E01'
            );
        });
    });

    it('submits the form from the link field', async () => {
        const onFileSelected = jest.fn();
        renderComponent(onFileSelected);

        const input = screen.getByRole('textbox', { name: /Google Drive video link/i });

        fireEvent.change(input, {
            target: { value: 'https://drive.google.com/file/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs/view' },
        });
        fireEvent.submit(input);

        await waitFor(() => {
            expect(onFileSelected).toHaveBeenCalledWith(
                '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs',
                'Google Drive Video'
            );
        });
    });

    it('disables the Load button when input is empty or invalid', () => {
        renderComponent();
        const loadButton = screen.getByRole('button', { name: /load video/i });
        expect(loadButton).toBeDisabled();

        const input = screen.getByRole('textbox', { name: /Google Drive video link/i });
        fireEvent.change(input, {
            target: { value: 'https://invalid-url.com/movie.mp4' },
        });
        expect(loadButton).toBeDisabled();
    });

    it('clears input when clear button is clicked', () => {
        renderComponent();
        const input = screen.getByRole('textbox', { name: /Google Drive video link/i }) as HTMLInputElement;

        fireEvent.change(input, {
            target: { value: 'https://drive.google.com/file/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs/view' },
        });
        expect(input.value).toBe('https://drive.google.com/file/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs/view');

        const clearButton = screen.getByRole('button', { name: 'Clear input' });
        fireEvent.click(clearButton);

        expect(input.value).toBe('');
    });
});

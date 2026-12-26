import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { IntlProvider } from 'react-intl';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import SubtitleViewer from './SubtitleViewer';
import { SubtitleService } from '../../services/SubtitleService';

jest.mock('../../services/SubtitleService', () => ({ SubtitleService: { fetchSubtitles: jest.fn() } }));
jest.mock('../../hooks/useDictionary', () => {
    const data = [{ id: 1, highlightedText: 'mountain', translatedText: 'гора & <b>вершина</b>' }];
    return { ...jest.requireActual('../../hooks/useDictionary'), useUserDictionaryItemsLight: () => ({ data }) };
});

const fetchSubtitles = SubtitleService.fetchSubtitles as jest.Mock;
const renderViewer = () => render(
    <QueryClientProvider client={new QueryClient()}>
        <IntlProvider locale="en" messages={{}}>
            <MemoryRouter initialEntries={['/subtitles/Up.srt']}>
                <Routes><Route path="/subtitles/:fileId" element={<SubtitleViewer />} /></Routes>
            </MemoryRouter>
        </IntlProvider>
    </QueryClientProvider>
);

describe('SubtitleViewer', () => {
    beforeEach(() => { fetchSubtitles.mockReset(); });

    it('marks saved words and shows their translation', async () => {
        fetchSubtitles.mockResolvedValue([{ text: 'We climbed the mountain.' }, 'It was cold.']);
        renderViewer();
        const word = await screen.findByText('mountain');
        expect(word.closest('p')).toHaveTextContent('We climbed the mountain.');
        expect(word.closest('p')).toHaveAttribute('data-index', '0');
        expect(screen.getByText('2 lines')).toBeInTheDocument();
        fireEvent.mouseOver(word);
        expect(await screen.findByRole('tooltip')).toHaveTextContent('гора & <b>вершина</b>');
    });

    it('shows tags of a file as text and never runs them', async () => {
        fetchSubtitles.mockResolvedValue(['&lt;img src=x onerror=alert(1)&gt; on the mountain']);
        const { container } = renderViewer();
        await screen.findByText('mountain');
        expect(container.querySelector('img')).toBeNull();
        expect(container.querySelector('[data-index="0"]')).toHaveTextContent('<img src=x onerror=alert(1)> on the mountain');
    });

    it('can load a file again after a failure', async () => {
        fetchSubtitles.mockRejectedValueOnce(new Error('no')).mockResolvedValue(['It was cold.']);
        renderViewer();
        fireEvent.click(await screen.findByRole('button', { name: 'Load again' }));
        expect(await screen.findByText('It was cold.')).toBeInTheDocument();
    });
});

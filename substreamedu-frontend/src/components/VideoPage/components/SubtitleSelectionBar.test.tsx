import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { IntlProvider } from 'react-intl';
import { SubtitleSelectionBar, SubtitleSelectionBarProps } from './SubtitleSelectionBar';

const renderWithIntl = (ui: React.ReactElement) => {
    return render(
        <IntlProvider locale="en" messages={{ 'videoPlayer.selectSubtitles': 'Select subtitles', 'noSubtitlesFound': 'No subtitles found' }}>
            {ui}
        </IntlProvider>
    );
};

describe('SubtitleSelectionBar Component', () => {
    const defaultProps: SubtitleSelectionBarProps = {
        subtitles: [],
        fileName: '',
        isSearchingSubtitles: false,
        subtitleInputRef: { current: null },
        onSelectSubtitle: jest.fn(),
        onSearchSubtitles: jest.fn(),
        onUploadSubtitles: jest.fn(),
    };

    it('renders empty description and search button when subtitles list is empty', () => {
        renderWithIntl(<SubtitleSelectionBar {...defaultProps} />);
        expect(screen.getByText('SRT · VTT')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /search subtitles/i })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /upload subtitles/i })).toBeInTheDocument();
    });

    it('offers saved tracks alongside search when subtitles exist', () => {
        const props = {
            ...defaultProps,
            subtitles: [{ name: 'English.srt' }, { name: 'Spanish.srt' }],
        };
        renderWithIntl(<SubtitleSelectionBar {...props} />);
        expect(screen.getByRole('combobox', { name: /Select subtitles/i })).toBeInTheDocument();
    });

    it('triggers onSearchSubtitles when clicking search button', () => {
        const onSearchSubtitles = jest.fn();
        renderWithIntl(<SubtitleSelectionBar {...defaultProps} onSearchSubtitles={onSearchSubtitles} />);
        const button = screen.getByRole('button', { name: /search subtitles/i });
        fireEvent.click(button);
        expect(onSearchSubtitles).toHaveBeenCalledTimes(1);
    });

    it('disables search button while searching', () => {
        renderWithIntl(<SubtitleSelectionBar {...defaultProps} isSearchingSubtitles={true} />);
        const button = screen.getByRole('button', { name: /searching subtitles/i });
        expect(button).toBeDisabled();
        expect(button).toHaveTextContent('Searching...');
    });

    it('handles file upload change', () => {
        const onUploadSubtitles = jest.fn();
        renderWithIntl(<SubtitleSelectionBar {...defaultProps} onUploadSubtitles={onUploadSubtitles} />);
        const input = document.getElementById('subtitle-upload-player') as HTMLInputElement;
        expect(input).toBeInTheDocument();

        fireEvent.change(input, {
            target: { files: [new File(['dummy srt'], 'sub.srt', { type: 'text/plain' })] }
        });
        expect(onUploadSubtitles).toHaveBeenCalledTimes(1);
    });

    it('opens the native file picker with a focusable button', () => {
        renderWithIntl(<SubtitleSelectionBar {...defaultProps} />);
        const input = document.getElementById('subtitle-upload-player') as HTMLInputElement;
        const open = jest.spyOn(input, 'click').mockImplementation(() => {});
        fireEvent.click(screen.getByRole('button', { name: /upload subtitles/i }));
        expect(open).toHaveBeenCalledTimes(1);
    });
});

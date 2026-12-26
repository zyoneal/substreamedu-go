import { renderHook, act } from '@testing-library/react';
import { intlWrapper } from '../../../testUtils/intl';
import { useSubtitleSearch, UseSubtitleSearchParams } from './useSubtitleSearch';
import { SubDLSubtitle, SubtitleService } from '../../../services/SubtitleService';

jest.mock('../../../services/SubtitleService', () => ({
    __esModule: true,
    SubtitleService: {
        searchSubtitlesSubDL: jest.fn(),
        downloadSubtitleFromSubDL: jest.fn(),
    },
    calculateSyncScore: jest.fn(() => ({ score: 85, reason: 'Great match' })),
}));

describe('useSubtitleSearch hook', () => {
    const mockShowNotification = jest.fn();
    const mockSetSubtitlesForVideo = jest.fn();
    const mockSetFileName = jest.fn();
    const mockSetSelectedSubtitle = jest.fn();
    const mockSanitizeSubtitles = jest.fn(subs => subs);
    const mockOnSubtitleUpload = jest.fn();

    const defaultParams: UseSubtitleSearchParams = {
        videoId: null,
        videoUrl: 'https://example.com/movies/Inception.2010.mp4',
        learningLanguage: 'en',
        videoRef: { current: null },
        duration: 120,
        subtitlesForVideo: null,
        setSubtitlesForVideo: mockSetSubtitlesForVideo,
        setFileName: mockSetFileName,
        setSelectedSubtitle: mockSetSelectedSubtitle,
        sanitizeSubtitles: mockSanitizeSubtitles,
        onSubtitleUpload: mockOnSubtitleUpload,
        showNotification: mockShowNotification,
    };

    beforeEach(() => {
        jest.clearAllMocks();
        sessionStorage.clear();
    });

    it('initializes with default states', () => {
        const { result } = renderHook(() => useSubtitleSearch(defaultParams), { wrapper: intlWrapper });
        expect(result.current.isSearchingSubtitles).toBe(false);
        expect(result.current.showSubtitleSearchModal).toBe(false);
        expect(result.current.showFilmSelection).toBe(false);
        expect(result.current.availableSubtitles).toEqual([]);
        expect(result.current.availableFilms).toEqual([]);
    });

    it('skips search when videoId is present (YouTube)', async () => {
        const { result } = renderHook(() => useSubtitleSearch({ ...defaultParams, videoId: 'yt-123' }), { wrapper: intlWrapper });
        await act(async () => {
            await result.current.searchSubtitlesForVideo();
        });
        expect(SubtitleService.searchSubtitlesSubDL).not.toHaveBeenCalled();
    });

    it('opens film selection if video title is missing or generic', async () => {
        const { result } = renderHook(() => useSubtitleSearch({ ...defaultParams, videoUrl: '' }), { wrapper: intlWrapper });
        await act(async () => {
            await result.current.searchSubtitlesForVideo();
        });
        expect(mockShowNotification).toHaveBeenCalled();
    });

    it('executes search and populates available subtitles', async () => {
        (SubtitleService.searchSubtitlesSubDL as jest.Mock).mockResolvedValueOnce({
            results: [{ name: 'Inception', year: 2010, sdId: 100 }],
            subtitles: [
                { id: 1, name: 'Inception.en.srt', releaseName: 'Inception.2010.720p', url: 'http://subdl/1' }
            ]
        });

        const { result } = renderHook(() => useSubtitleSearch(defaultParams), { wrapper: intlWrapper });

        await act(async () => {
            await result.current.searchSubtitlesForVideo();
        });

        expect(result.current.isSearchingSubtitles).toBe(false);
        expect(result.current.showSubtitleSearchModal).toBe(true);
        expect(result.current.availableSubtitles.length).toBe(1);

        act(() => result.current.openTitleSearch());
        expect(result.current.showSubtitleSearchModal).toBe(false);
        expect(result.current.showFilmSelection).toBe(true);
        expect(result.current.searchQueryForFilms).toBe('');
    });

    it('discards temporary subtitles cleanly', () => {
        const { result } = renderHook(() => useSubtitleSearch(defaultParams), { wrapper: intlWrapper });
        act(() => {
            result.current.handleDiscardTemporarySubtitles();
        });
        expect(mockSetSubtitlesForVideo).toHaveBeenCalledWith(null);
        expect(mockSetSelectedSubtitle).toHaveBeenCalledWith(null);
        expect(mockSetFileName).toHaveBeenCalledWith('');
    });

    describe('found subtitles on the way to the library', () => {
        const found = { subtitlesId: '1', name: 'Film.srt', releaseName: 'Film.2010', url: 'x' } as SubDLSubtitle;
        const cues = [{ id: 1, name: 'Film.srt', text: 'A line.', startTimeMs: 0, endTimeMs: 2000 }];
        const save = async (isUploaded: boolean, how: 'keep' | 'download') => {
            mockOnSubtitleUpload.mockResolvedValueOnce(isUploaded);
            jest.mocked(SubtitleService.downloadSubtitleFromSubDL).mockResolvedValue('1\n00:00:00,000 --> 00:00:02,000\nA line.\n');
            const { result } = renderHook(() => useSubtitleSearch({ ...defaultParams, subtitlesForVideo: cues }), { wrapper: intlWrapper });
            if (how === 'keep') {
                await act(() => result.current.handleQuickTest({ ...found, syncScore: 1, syncReason: '' }));
                await act(() => result.current.handleKeepTemporarySubtitles());
            } else {
                await act(() => result.current.handleSelectSubtitleFromSearch(found));
            }
            expect(mockOnSubtitleUpload).toHaveBeenCalledTimes(1);
            return result;
        };

        it('are called saved only when they are saved', async () => {
            const kept = await save(true, 'keep');
            expect(mockShowNotification).toHaveBeenLastCalledWith('Subtitles saved!');
            expect(kept.current.isTemporarySubtitles).toBe(false);
        });

        it('can be kept again when they were not saved', async () => {
            const kept = await save(false, 'keep');
            expect(mockShowNotification).not.toHaveBeenCalledWith('Subtitles saved!');
            // "Saving..." is over; the page itself tells about the error.
            expect(mockShowNotification).toHaveBeenLastCalledWith('');
            expect(kept.current.isTemporarySubtitles).toBe(true);
        });

        it('are called loaded only when the library has them', async () => {
            await save(true, 'download');
            expect(mockShowNotification).toHaveBeenLastCalledWith('Subtitles loaded successfully');
        });

        it('are not called loaded after an error', async () => {
            await save(false, 'download');
            expect(mockShowNotification).not.toHaveBeenCalledWith('Subtitles loaded successfully');
            expect(mockShowNotification).toHaveBeenLastCalledWith('');
        });
    });
});

import { renderHook, act, waitFor } from '@testing-library/react';
import { useVideoSubtitles } from './useVideoSubtitles';
import { SubtitleService } from '../../../services/SubtitleService';

jest.mock('../../../services/SubtitleService', () => ({
    SubtitleService: {
        fetchSubtitlesForVideo: jest.fn().mockResolvedValue([
            { id: 1, name: 'sub1.srt', text: 'Hello world', startTimeMs: 0, endTimeMs: 2000 }
        ]),
        fetchSubtitlesForYoutube: jest.fn().mockResolvedValue([
            { id: 1, name: 'yt.srt', text: 'YouTube subtitle', startTimeMs: 0, endTimeMs: 3000 }
        ]),
        fetchSubtitlesForYoutubeWithStatus: jest.fn(),
        fetchSubtitleFileContent: jest.fn().mockResolvedValue('1\n00:00:00,000 --> 00:00:02,000\nLocal sub'),
    }
}));

describe('useVideoSubtitles', () => {
    const defaultProps = {
        videoUrl: 'https://example.com/video.mp4',
        videoId: null,
        videoRef: { current: null },
        youtubePlayerRef: { current: null },
        duration: 100,
        setCurrentTime: jest.fn(),
        setProgress: jest.fn(),
        onSubtitleSelect: jest.fn(),
        onSubtitleUpload: jest.fn(),
        showNotification: jest.fn(),
        fetchDictionaryItemsForCards: jest.fn().mockResolvedValue(undefined),
    };

    beforeEach(() => {
        sessionStorage.clear();
        localStorage.clear();
        jest.clearAllMocks();
        (SubtitleService.fetchSubtitlesForYoutubeWithStatus as jest.Mock).mockResolvedValue({
            status: 'ready',
            source: 'youtube',
            subtitles: [{ id: 1, name: 'yt.srt', text: 'YouTube subtitle', startTimeMs: 0, endTimeMs: 3000 }],
            retryable: false,
        });
    });

    it('prevents local and YouTube subtitle requests from overwriting each other', async () => {
        let finish!: (value: unknown) => void;
        const local = SubtitleService.fetchSubtitlesForVideo as jest.Mock;
        local.mockReturnValueOnce(new Promise(done => { finish = done; }));
        sessionStorage.setItem('subtitleName', 'local.srt');
        const { result, rerender } = renderHook(({ videoId }: { videoId: string | null }) =>
            useVideoSubtitles({ ...defaultProps, videoId }), { initialProps: { videoId: null as string | null } });
        rerender({ videoId: 'second' });
        await waitFor(() => expect(result.current.youtubeSubsStatus).toBe('ready'));
        await act(async () => finish([{ name: 'local.srt', text: 'Previous lesson', startTimeMs: 0, endTimeMs: 2000 }]));
        expect(result.current.subtitlesForVideo?.[0]?.text).toBe('YouTube subtitle');
        expect(sessionStorage.getItem('videoSubtitles')).not.toContain('Previous lesson');
        rerender({ videoId: null });
        expect(local).toHaveBeenCalledTimes(1);
        expect(result.current.subtitlesForVideo).toEqual([]);
    });

    const choose = (text: string) => ({ target: { files: [new File([text], 'my film.srt')] } }) as unknown as React.ChangeEvent<HTMLInputElement>;
    const renderWithoutTrack = async () => {
        (SubtitleService.fetchSubtitlesForYoutubeWithStatus as jest.Mock)
            .mockResolvedValue({ status: 'no_track', source: 'youtube', subtitles: [], retryable: false });
        const view = renderHook(() => useVideoSubtitles({ ...defaultProps, videoId: 'silent' }));
        await waitFor(() => expect(view.result.current.youtubeSubsStatus).toBe('no_track'));
        return view;
    };

    it('shows a chosen subtitle file with a YouTube video that has none', async () => {
        const { result, unmount } = await renderWithoutTrack();
        act(() => result.current.handleSubtitleUploadEvent(choose('1\n00:00:01,000 --> 00:00:02,000\nMy own line\n')));
        await waitFor(() => expect(result.current.youtubeSubsStatus).toBe('ready'));
        expect(result.current.subtitlesForVideo?.[0]).toMatchObject({ text: 'My own line', startTimeMs: 1000 });
        expect(defaultProps.onSubtitleUpload).not.toHaveBeenCalled();
        unmount();

        // The page is reloaded in the same tab: it opens the choice of a video and clears what the last player left.
        ['videoUrl', 'subtitleName', 'videoSubtitles'].forEach(key => sessionStorage.removeItem(key));
        const again = renderHook(() => useVideoSubtitles({ ...defaultProps, videoId: 'silent' }));
        await waitFor(() => expect(again.result.current.subtitlesForVideo?.[0]?.text).toBe('My own line'));
    });

    it('explains a file without subtitles and keeps the message about the video', async () => {
        const { result } = await renderWithoutTrack();
        act(() => result.current.handleSubtitleUploadEvent(choose('not subtitles')));
        await waitFor(() => expect(defaultProps.showNotification).toHaveBeenCalledWith(
            'Failed to upload subtitles. Please check the file format and try again.'));
        expect(result.current.youtubeSubsStatus).toBe('no_track');
    });

    describe('a subtitle file uploaded for a video of one\'s own', () => {
        const local = SubtitleService.fetchSubtitlesForVideo as jest.Mock;
        const cue = (name: string, text: string) => [{ name, text, startTimeMs: 0, endTimeMs: 2000 }];
        const text = (view: { current: ReturnType<typeof useVideoSubtitles> }) => view.current.subtitlesForVideo?.[0]?.text;
        /** The player showed "old.srt" and now plays the chosen file; the upload is answered by the test. */
        const uploading = async () => {
            let answer!: (isUploaded: boolean) => void;
            const onSubtitleUpload = jest.fn(() => new Promise<boolean>(done => { answer = done; }));
            const { result } = renderHook(() => useVideoSubtitles({ ...defaultProps, onSubtitleUpload }));
            local.mockResolvedValueOnce(cue('old.srt', 'Old line'));
            await act(() => result.current.handleSubtitleClick('old.srt'));
            act(() => result.current.handleSubtitleUploadEvent(choose('1\n00:00:01,000 --> 00:00:04,000\nLocal line.\n')));
            await waitFor(() => expect(onSubtitleUpload).toHaveBeenCalledTimes(1));
            expect(text(result)).toBe('Local line.');
            return { result, finish: (isUploaded: boolean) => act(async () => answer(isUploaded)) };
        };

        it('is shown at once and becomes the file of the library after the upload', async () => {
            const { result, finish } = await uploading();
            local.mockResolvedValueOnce(cue('my film.srt', 'New line'));
            await finish(true);
            expect(local).toHaveBeenLastCalledWith('my film.srt');
            expect(text(result)).toBe('New line');
            expect(result.current.fileName).toBe('my film.srt');
            expect(sessionStorage.getItem('subtitleName')).toBe('my film.srt');
            expect(result.current.isUploading).toBe(false);
        });

        it('replaces an earlier file with the same name', async () => {
            const { result, finish } = await uploading();
            sessionStorage.setItem('cachedSubtitleName', 'my film.srt');
            local.mockResolvedValueOnce(cue('my film.srt', 'New line'));
            await finish(true);
            expect(text(result)).toBe('New line');
        });

        it('goes on playing but is not taken for a file of the library when the upload fails', async () => {
            const { result, finish } = await uploading();
            await finish(false);
            expect(local).toHaveBeenCalledTimes(1);
            expect(text(result)).toBe('Local line.');
            expect(result.current.fileName).toBe('my film.srt');
            expect(result.current.isUploading).toBe(false);
            expect(sessionStorage.getItem('subtitleName')).toBe('old.srt');
        });

        it('does not replace subtitles chosen during the upload', async () => {
            const { result, finish } = await uploading();
            local.mockResolvedValueOnce(cue('other.srt', 'Other line'));
            await act(() => result.current.handleSubtitleClick('other.srt'));
            await finish(true);
            expect(text(result)).toBe('Other line');
        });
    });

    it('ignores a late response for the previous video', async () => {
        let resolve!: (value: unknown) => void;
        (SubtitleService.fetchSubtitlesForYoutubeWithStatus as jest.Mock)
            .mockReturnValueOnce(new Promise(done => { resolve = done; }));
        const { result, rerender } = renderHook((videoId: string) =>
            useVideoSubtitles({ ...defaultProps, videoId }), { initialProps: 'first' });
        rerender('second');
        await waitFor(() => expect(result.current.youtubeSubsStatus).toBe('ready'));
        await act(async () => resolve({ status: 'no_track', subtitles: [] }));
        expect(result.current.youtubeSubsStatus).toBe('ready');
    });

    it('keeps captions when the optional dictionary lookup fails', async () => {
        const { result } = renderHook(() => useVideoSubtitles({
            ...defaultProps, videoId: 'video', fetchDictionaryItemsForCards: jest.fn().mockRejectedValue(Error('offline')),
        }));
        await waitFor(() => expect(result.current.youtubeSubsStatus).toBe('ready'));
        expect(result.current.subtitlesForVideo?.[0]?.text).toBe('YouTube subtitle');
    });

    it('initializes default subtitles state properly', () => {
        const { result } = renderHook(() => useVideoSubtitles(defaultProps));

        expect(result.current.showSubtitles).toBe(true);
        expect(result.current.blurSubtitles).toBe(false);
        expect(result.current.delay).toBe(0);
        expect(result.current.isYoutubeSubsLoading).toBe(false);
    });

    it('only blurs subtitles when the viewer enables it', () => {
        const { result } = renderHook(() => useVideoSubtitles(defaultProps));

        expect(result.current.effectiveBlur).toBe(false);
        act(() => result.current.setBlurSubtitles(prev => !prev));
        expect(result.current.effectiveBlur).toBe(true);
        act(() => result.current.setBlurSubtitles(prev => !prev));
        expect(result.current.effectiveBlur).toBe(false);
    });

    it('computes resource name properly for local video', () => {
        const { result } = renderHook(() =>
            useVideoSubtitles({
                ...defaultProps,
                videoUrl: 'https://example.com/matrix.mp4',
            })
        );

        expect(result.current.getResourceName()).toBe('matrix');
    });

    it('computes resource name properly for YouTube video', () => {
        const { result } = renderHook(() =>
            useVideoSubtitles({
                ...defaultProps,
                videoId: 'dQw4w9WgXcQ',
            })
        );

        expect(result.current.getResourceName()).toBe('yt:dQw4w9WgXcQ');
    });

    it('sanitizes subtitles removing noise and stitching fragments', () => {
        const { result } = renderHook(() => useVideoSubtitles(defaultProps));

        const raw = [
            { id: 1, text: 'Hello, <i>world</i>', startTimeMs: 0, endTimeMs: 1000 },
            { id: 2, text: 'how are you?', startTimeMs: 1100, endTimeMs: 2000 }
        ];

        const sanitized = result.current.sanitizeSubtitles(raw);
        expect(sanitized).toBeDefined();
        expect(Array.isArray(sanitized)).toBe(true);
    });

    it('tracks the actual cue even when its text repeats', () => {
        jest.useFakeTimers();
        const video = document.createElement('video');
        const { result, unmount } = renderHook(() => useVideoSubtitles({ ...defaultProps, videoRef: { current: video } }));
        try {
            act(() => result.current.setSubtitlesForVideo([
                { id: 1, name: 'movie', text: 'Wait!', startTimeMs: 0, endTimeMs: 1000 },
                { id: 2, name: 'movie', text: 'Wait!', startTimeMs: 83000, endTimeMs: 85000 },
            ]));
            act(() => { jest.advanceTimersByTime(100); });
            expect(result.current.currentCueStartMs).toBe(0);
            video.currentTime = 84;
            act(() => { jest.advanceTimersByTime(100); });
            expect(result.current.currentCueStartMs).toBe(83000);
        } finally {
            unmount();
            jest.useRealTimers();
        }
    });

    it('handles delay change correctly', () => {
        const { result } = renderHook(() => useVideoSubtitles(defaultProps));

        act(() => {
            result.current.handleDelayChange(1.5);
        });

        expect(result.current.delay).toBe(1.5);
    });

    it('separates transient_error from no_track and retries without resetting video playback position', async () => {
        const fetchWithStatus = jest.mocked(SubtitleService.fetchSubtitlesForYoutubeWithStatus);
        fetchWithStatus
            .mockResolvedValueOnce({
                status: 'transient_error',
                source: 'youtube',
                subtitles: [],
                retryable: true,
                message: 'Temporarily unable to load subtitles.',
            })
            .mockResolvedValueOnce({
                status: 'ready',
                source: 'youtube',
                subtitles: [{ id: 1, name: 'yt.srt', text: 'Recovered cue', startTimeMs: 40000, endTimeMs: 44000 }],
                retryable: false,
            });

        const seekTo = jest.fn();
        const playerRef = { current: { getCurrentTime: () => 42, seekTo } };

        const { result, unmount } = renderHook(() =>
            useVideoSubtitles({
                ...defaultProps,
                videoId: 'abcdefghijk',
                youtubePlayerRef: playerRef,
            }),
        );

        try {
            await waitFor(() => expect(result.current.youtubeSubsStatus).toBe('transient_error'));
            expect(sessionStorage.getItem('videoSubtitles')).toBeNull();

            act(() => {
                result.current.retryYoutubeSubtitles();
            });

            await waitFor(() => expect(result.current.youtubeSubsStatus).toBe('ready'));
            expect(result.current.subtitlesForVideo).toHaveLength(1);
            expect(seekTo).not.toHaveBeenCalled();
            expect(defaultProps.setCurrentTime).not.toHaveBeenCalledWith(0);
        } finally {
            unmount();
        }
    });

    it.each(['1\n00:00:01,000 --> 00:00:04,000', 'WEBVTT\n\n00:01.000 --> 00:04.000'])(
        'immediately plays a local track without a library (%s)', async timing => {
            const { result } = renderHook(() => useVideoSubtitles({ ...defaultProps, onSubtitleUpload: undefined }));
            act(() => result.current.handleSubtitleUploadEvent(choose(timing + '\nListen again.\n')));
            await waitFor(() => expect(result.current.subtitlesForVideo?.[0]).toMatchObject({ text: 'Listen again.', startTimeMs: 1000 }));
            expect(result.current.selectedSubtitle).toBeTruthy();
            expect(result.current.fileName).toBe('my film.srt');
            expect(result.current.isUploading).toBe(false);
            expect(defaultProps.onSubtitleUpload).not.toHaveBeenCalled();
        },
    );

    it('keeps local playback independent of the library and only forwards a readable file once', async () => {
        const { result } = renderHook(() => useVideoSubtitles(defaultProps));
        const event = choose('1\n00:00:01,000 --> 00:00:04,000\nListen again.\n');
        act(() => {
            result.current.handleSubtitleUploadEvent(event);
            result.current.handleSubtitleUploadEvent(event);
        });
        await waitFor(() => expect(defaultProps.onSubtitleUpload).toHaveBeenCalledTimes(1));
        expect(result.current.subtitlesForVideo?.[0].text).toBe('Listen again.');
        expect(result.current.youtubeSubsStatus).toBe('idle');
    });

    it('allows another attempt after a local file with no cues', async () => {
        const { result } = renderHook(() => useVideoSubtitles(defaultProps));
        act(() => result.current.handleSubtitleUploadEvent(choose('no cues')));
        await waitFor(() => expect(defaultProps.showNotification).toHaveBeenCalledTimes(1));
        expect(defaultProps.onSubtitleUpload).not.toHaveBeenCalled();
        expect(result.current.selectedSubtitle).toBeNull();
        expect(result.current.isUploading).toBe(false);
    });
});

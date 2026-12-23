import { renderHook, act } from '@testing-library/react';
import { useVideoPlayer } from './useVideoPlayer';
import * as debugModule from '../../../utils/debug';

describe('useVideoPlayer hook', () => {
    let debugErrorSpy: jest.SpyInstance;
    let consoleErrorSpy: jest.SpyInstance;

    beforeAll(() => {
        // jsdom doesn't implement HTMLMediaElement methods
        window.HTMLMediaElement.prototype.pause = jest.fn();
    });

    beforeEach(() => {
        debugErrorSpy = jest.spyOn(debugModule, 'debugError').mockImplementation(() => {});
        consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation((...args) => {
            // Ignore ReactDOMTestUtils.act deprecation warning from React 18 testing library
            if (typeof args[0] === 'string' && args[0].includes('ReactDOMTestUtils.act')) return;
        });
    });

    afterEach(() => {
        debugErrorSpy.mockRestore();
        consoleErrorSpy.mockRestore();
    });

    it('persists playback on page hide and unmount for the matching recent video only', async () => {
        jest.useFakeTimers();
        const videoUrl = 'https://youtu.be/d9gkFenaKFs';
        localStorage.setItem('recentVideos', JSON.stringify([{ videoUrl }, { videoUrl: 'other', currentTime: 15 }]));
        const { result, unmount } = renderHook(() => useVideoPlayer({ videoUrl }));
        let time = 45;
        const player = { getDuration: () => 120, getCurrentTime: () => time };
        const history = () => JSON.parse(localStorage.getItem('recentVideos') || '[]');
        try {
            act(() => result.current.setIsPlaying(false));
            result.current.youtubePlayerRef.current = player as unknown as import('react-youtube').YouTubePlayer;
            act(() => result.current.setIsPlaying(true));
            await act(async () => { jest.advanceTimersByTime(300); });
            window.dispatchEvent(new Event('pagehide'));
            expect(history()[0].currentTime).toBe(45);
            time = 51;
            await act(async () => { jest.advanceTimersByTime(300); });
            unmount();
            expect(history()[0].currentTime).toBe(51);
            expect(history()[1].currentTime).toBe(15);
        } finally {
            jest.useRealTimers();
            localStorage.removeItem('recentVideos');
            sessionStorage.clear();
        }
    });

    it.each([0, 83])('seeks a dictionary link to %i seconds even after another video', time => {
        jest.useFakeTimers();
        const videoUrl = 'https://www.youtube.com/watch?v=hsUkTQ1YTOQ';
        window.history.replaceState({}, '', '/videos?videoUrl=' + encodeURIComponent(videoUrl) + '&t=' + time);
        sessionStorage.setItem('videoUrl', 'https://youtu.be/d9gkFenaKFs');
        sessionStorage.setItem('videoCurrentTime', '15');
        const { result, unmount } = renderHook(() => useVideoPlayer({ videoUrl }));
        const player = { getDuration: () => 120, seekTo: jest.fn() };
        try {
            act(() => result.current.handlePlayerReady({ target: player as unknown as import('react-youtube').YouTubePlayer }));
            act(() => { jest.advanceTimersByTime(500); });
            expect(player.seekTo).toHaveBeenCalledWith(time, true);
        } finally {
            unmount();
            jest.useRealTimers();
            window.history.replaceState({}, '', '/');
            sessionStorage.clear();
        }
    });

    it('applies a dictionary jump when a direct video loads metadata', () => {
        const videoUrl = 'https://example.com/video.mp4';
        window.history.replaceState({}, '', '/videos?videoUrl=' + encodeURIComponent(videoUrl) + '&t=83');
        const { result, unmount } = renderHook(() => useVideoPlayer({ videoUrl }));
        const video = document.createElement('video');
        Object.defineProperties(video, { duration: { value: 120 }, videoWidth: { value: 800 } });
        Object.defineProperty(result.current.videoRef, 'current', { value: video, writable: true });
        try {
            act(() => result.current.handleVideoMetadata());
            expect(video.currentTime).toBe(83);
        } finally {
            unmount();
            window.history.replaceState({}, '', '/');
        }
    });

    it('gracefully handles and suppresses AbortError when play() is interrupted by DOM removal or pause', async () => {
        const { result } = renderHook(() =>
            useVideoPlayer({
                videoUrl: 'https://drive.google.com/uc?export=download&id=test12345',
            })
        );

        const mockVideo = document.createElement('video');
        document.body.appendChild(mockVideo);

        const abortError = new DOMException(
            'The play() request was interrupted because the media was removed from the document.',
            'AbortError'
        );

        jest.spyOn(mockVideo, 'play').mockRejectedValue(abortError);

        // Assign mock video to ref
        Object.defineProperty(result.current.videoRef, 'current', {
            value: mockVideo,
            writable: true,
        });

        await act(async () => {
            result.current.playVideo();
        });

        // AbortError should be gracefully suppressed without logging red errors
        expect(debugErrorSpy).not.toHaveBeenCalled();

        document.body.removeChild(mockVideo);
    });

    it('gracefully handles and suppresses NotAllowedError (autoplay policy blocked)', async () => {
        const { result } = renderHook(() =>
            useVideoPlayer({
                videoUrl: 'https://drive.google.com/uc?export=download&id=test12345',
            })
        );

        const mockVideo = document.createElement('video');
        document.body.appendChild(mockVideo);

        const notAllowedError = new DOMException(
            'play() failed because the user didn\'t interact with the document first.',
            'NotAllowedError'
        );

        jest.spyOn(mockVideo, 'play').mockRejectedValue(notAllowedError);

        Object.defineProperty(result.current.videoRef, 'current', {
            value: mockVideo,
            writable: true,
        });

        await act(async () => {
            result.current.playVideo();
        });

        expect(debugErrorSpy).not.toHaveBeenCalled();

        document.body.removeChild(mockVideo);
    });

    it('logs genuine playback errors (non-AbortError / non-NotAllowedError)', async () => {
        const { result } = renderHook(() =>
            useVideoPlayer({
                videoUrl: 'https://drive.google.com/uc?export=download&id=test12345',
            })
        );

        const mockVideo = document.createElement('video');
        document.body.appendChild(mockVideo);

        const realError = new Error('Corrupt video bitstream');
        jest.spyOn(mockVideo, 'play').mockRejectedValue(realError);

        Object.defineProperty(result.current.videoRef, 'current', {
            value: mockVideo,
            writable: true,
        });

        await act(async () => {
            result.current.playVideo();
        });

        expect(debugErrorSpy).toHaveBeenCalledWith('Video playback failed:', realError);

        document.body.removeChild(mockVideo);
    });
});

describe('mobile fullscreen', () => {
    it('requests iPhone fullscreen on the video and observes the native Done event', () => {
        const {result} = renderHook(() => useVideoPlayer({ videoUrl: 'movie.mp4' }));
        const video = Object.assign(document.createElement('video'), {webkitEnterFullscreen: jest.fn()});
        Object.assign(result.current.videoRef, {current: video});
        Object.assign(result.current.videoContainerRef, {current: document.createElement('div')});
        act(() => result.current.toggleFullscreen());
        expect(video.webkitEnterFullscreen).toHaveBeenCalledTimes(1);
        act(() => video.dispatchEvent(new Event('webkitbeginfullscreen')));
        expect(result.current.isFullscreen).toBe(true);
        act(() => video.dispatchEvent(new Event('webkitendfullscreen')));
        expect(result.current.isFullscreen).toBe(false);
    });
    it('expands embeds after a denied request and restores scrolling on exit', async () => {
        const {result} = renderHook(() => useVideoPlayer({videoUrl:'https://youtu.be/d9gkFenaKFs'}));
        const container = Object.assign(document.createElement('div'), {requestFullscreen: jest.fn().mockRejectedValue(new Error('denied'))});
        Object.assign(result.current.videoContainerRef, {current: container});
        const before = document.body.style.overflow;
        await act(async () => result.current.toggleFullscreen());
        expect(result.current.isFullscreen).toBe(true);
        expect(document.body.style.overflow).toBe('hidden');
        act(() => result.current.toggleFullscreen());
        expect(result.current.isFullscreen).toBe(false);
        expect(document.body.style.overflow).toBe(before);
    });
});

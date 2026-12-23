import { renderHook, act } from '@testing-library/react';
import { useVoiceRecorder } from './useVoiceRecorder';

class MockMediaRecorder {
    static isTypeSupported = jest.fn(() => true);
    state: 'inactive' | 'recording' = 'inactive';
    mimeType: string;
    ondataavailable: ((e: { data: Blob }) => void) | null = null;
    onstop: (() => void) | null = null;
    onerror: (() => void) | null = null;

    constructor(_stream: MediaStream, options?: { mimeType?: string }) {
        this.mimeType = options?.mimeType || 'audio/webm';
    }

    start() {
        this.state = 'recording';
    }

    stop() {
        if (this.state === 'inactive') return;
        this.state = 'inactive';
        this.ondataavailable?.({ data: new Blob(['spoken-audio'], { type: this.mimeType }) });
        this.onstop?.();
    }
}

describe('useVoiceRecorder', () => {
    const originalMediaRecorder = (window as unknown as { MediaRecorder?: unknown }).MediaRecorder;
    const originalMediaDevices = navigator.mediaDevices;

    beforeEach(() => {
        jest.useFakeTimers();
        (window as unknown as { MediaRecorder: unknown }).MediaRecorder = MockMediaRecorder;
        Object.defineProperty(navigator, 'mediaDevices', {
            configurable: true,
            value: {
                getUserMedia: jest.fn().mockResolvedValue({
                    getTracks: () => [{ stop: jest.fn() }],
                }),
            },
        });
    });

    afterEach(() => {
        jest.useRealTimers();
        (window as unknown as { MediaRecorder?: unknown }).MediaRecorder = originalMediaRecorder;
        Object.defineProperty(navigator, 'mediaDevices', {
            configurable: true,
            value: originalMediaDevices,
        });
    });

    it('discards a recording on reset or unmount without uploading', async () => {
        const onStop = jest.fn();
        const { result, unmount } = renderHook(() => useVoiceRecorder({ onStop }));
        await act(async () => result.current.startRecording());
        act(() => result.current.reset());
        await act(async () => result.current.startRecording());
        unmount();
        expect(onStop).not.toHaveBeenCalled();
    });

    it('releases late microphone access and allows only one permission request', async () => {
        const stop = jest.fn();
        const request = navigator.mediaDevices.getUserMedia as jest.Mock;
        request.mockResolvedValue({ getTracks: () => [{ stop }] });
        const { result, unmount } = renderHook(() => useVoiceRecorder());
        await act(async () => {
            const first = result.current.startRecording();
            const second = result.current.startRecording();
            unmount();
            await Promise.all([first, second]);
        });
        expect(request).toHaveBeenCalledTimes(1);
        expect(stop).toHaveBeenCalledTimes(1);
    });

    it('records audio, stops manually, and delivers audioBlob to onStop', async () => {
        const onStop = jest.fn();
        const { result } = renderHook(() => useVoiceRecorder({ maxDurationSec: 20, onStop }));

        expect(result.current.isSupported).toBe(true);
        expect(result.current.status).toBe('idle');

        await act(async () => {
            await result.current.startRecording();
        });
        expect(result.current.status).toBe('recording');

        act(() => {
            result.current.stopRecording();
        });

        expect(result.current.status).toBe('stopped');
        expect(result.current.audioBlob).toBeInstanceOf(Blob);
        expect(onStop).toHaveBeenCalledTimes(1);
    });

    it('auto-stops recording when maxDurationSec is reached', async () => {
        const onStop = jest.fn();
        const { result } = renderHook(() => useVoiceRecorder({ maxDurationSec: 3, onStop }));

        await act(async () => {
            await result.current.startRecording();
        });
        expect(result.current.status).toBe('recording');

        act(() => {
            jest.advanceTimersByTime(3500);
        });

        expect(result.current.status).toBe('stopped');
        expect(onStop).toHaveBeenCalledTimes(1);
    });

    it('sets a clear permission error when microphone access is denied', async () => {
        const deniedError = new Error('Permission denied');
        deniedError.name = 'NotAllowedError';
        (navigator.mediaDevices.getUserMedia as jest.Mock).mockRejectedValueOnce(deniedError);

        const { result } = renderHook(() => useVoiceRecorder());

        await act(async () => {
            await result.current.startRecording();
        });

        expect(result.current.status).toBe('error');
        expect(result.current.error).toMatch(/permission was denied/i);
    });
});

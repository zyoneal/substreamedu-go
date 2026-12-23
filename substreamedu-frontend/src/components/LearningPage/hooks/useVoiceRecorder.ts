import { useState, useRef, useCallback, useEffect } from 'react';

export type VoiceRecorderStatus = 'idle' | 'requesting' | 'recording' | 'stopped' | 'error';

export interface UseVoiceRecorderOptions {
    maxDurationSec?: number;
    onStop?: (blob: Blob) => void;
}

export interface UseVoiceRecorderResult {
    isSupported: boolean;
    status: VoiceRecorderStatus;
    elapsedSec: number;
    maxDurationSec: number;
    audioBlob: Blob | null;
    error: string | null;
    startRecording: () => Promise<void>;
    stopRecording: () => void;
    reset: () => void;
}

const PREFERRED_MIME_TYPES = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/ogg;codecs=opus',
    'audio/mp4',
];

function selectSupportedMimeType(): string {
    if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
        return '';
    }
    for (const mime of PREFERRED_MIME_TYPES) {
        if (MediaRecorder.isTypeSupported(mime)) {
            return mime;
        }
    }
    return '';
}

export function useVoiceRecorder(options: UseVoiceRecorderOptions = {}): UseVoiceRecorderResult {
    const maxDurationSec = options.maxDurationSec ?? 20;
    const onStopRef = useRef(options.onStop);
    onStopRef.current = options.onStop;

    const isSupported =
        typeof window !== 'undefined' &&
        typeof MediaRecorder !== 'undefined' &&
        typeof navigator !== 'undefined' &&
        Boolean(navigator.mediaDevices?.getUserMedia);

    const [status, setStatus] = useState<VoiceRecorderStatus>('idle');
    const [elapsedSec, setElapsedSec] = useState(0);
    const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
    const [error, setError] = useState<string | null>(null);

    const request = useRef(0);
    const starting = useRef(false);
    const recorderRef = useRef<MediaRecorder | null>(null);
    const streamRef = useRef<MediaStream | null>(null);
    const chunksRef = useRef<Blob[]>([]);
    const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

    const clearTimer = useCallback(() => {
        if (timerRef.current !== null) {
            clearInterval(timerRef.current);
            timerRef.current = null;
        }
    }, []);

    const releaseStream = useCallback(() => {
        if (streamRef.current) {
            streamRef.current.getTracks().forEach((track) => track.stop());
            streamRef.current = null;
        }
    }, []);

    const stopRecording = useCallback(() => {
        clearTimer();
        const recorder = recorderRef.current;
        if (recorder && recorder.state !== 'inactive') {
            recorder.stop();
        }
    }, [clearTimer]);

    const startRecording = useCallback(async () => {
        if (!isSupported) {
            setStatus('error');
            setError('Microphone recording is not supported in this browser.');
            return;
        }

        if (starting.current || recorderRef.current) return;
        const attempt = ++request.current;
        starting.current = true;
        setStatus('requesting');
        setError(null);
        setAudioBlob(null);
        setElapsedSec(0);
        chunksRef.current = [];

        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            if (request.current !== attempt) {
                stream.getTracks().forEach(track => track.stop());
                return;
            }
            streamRef.current = stream;

            const mimeType = selectSupportedMimeType();
            const recorder = mimeType
                ? new MediaRecorder(stream, { mimeType })
                : new MediaRecorder(stream);

            recorderRef.current = recorder;

            recorder.ondataavailable = (event: BlobEvent) => {
                if (recorderRef.current !== recorder) return;
                if (event.data && event.data.size > 0) {
                    chunksRef.current.push(event.data);
                }
            };

            recorder.onstop = () => {
                if (recorderRef.current !== recorder) return;
                clearTimer();
                releaseStream();
                const blobType = recorder.mimeType || mimeType || 'audio/webm';
                const blob = new Blob(chunksRef.current, { type: blobType });
                chunksRef.current = [];
                recorderRef.current = null;

                if (blob.size === 0) {
                    setStatus('error');
                    setError('No audio was captured. Please try speaking again.');
                    return;
                }

                setAudioBlob(blob);
                setStatus('stopped');
                onStopRef.current?.(blob);
            };

            recorder.onerror = () => {
                if (recorderRef.current !== recorder) return;
                clearTimer();
                releaseStream();
                recorderRef.current = null;
                setStatus('error');
                setError('Microphone recording failed. Please try again.');
            };

            recorder.start();
            setStatus('recording');

            const startedAt = Date.now();
            timerRef.current = setInterval(() => {
                const nextSec = Math.floor((Date.now() - startedAt) / 1000);
                setElapsedSec(nextSec);
                if (nextSec >= maxDurationSec) {
                    stopRecording();
                }
            }, 250);
        } catch (err) {
            if (request.current !== attempt) return;
            recorderRef.current = null;
            releaseStream();
            setStatus('error');
            const name = err instanceof Error ? err.name : '';
            if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
                setError('Microphone permission was denied. Enable microphone access to use Voice Recall.');
            } else {
                setError('Could not access microphone. Please check your audio input device.');
            }
        } finally {
            if (request.current === attempt) starting.current = false;
        }
    }, [isSupported, maxDurationSec, clearTimer, releaseStream, stopRecording]);

    const discard = useCallback(() => {
        request.current++;
        starting.current = false;
        clearTimer();
        // Detach first. stop() can emit both data and stop events asynchronously.
        const recorder = recorderRef.current;
        recorderRef.current = null;
        chunksRef.current = [];
        if (recorder && recorder.state !== 'inactive') recorder.stop();
        releaseStream();
    }, [clearTimer, releaseStream]);

    const reset = useCallback(() => {
        discard();
        setStatus('idle');
        setElapsedSec(0);
        setAudioBlob(null);
        setError(null);
    }, [discard]);

    useEffect(() => discard, [discard]);

    return {
        isSupported,
        status,
        elapsedSec,
        maxDurationSec,
        audioBlob,
        error,
        startRecording,
        stopRecording,
        reset,
    };
}

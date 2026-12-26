import React, { useState, useEffect, useCallback, useRef } from 'react';
import { SubtitleService, SubDLSubtitle } from '../../../services/SubtitleService';
import { cleanSubtitleText } from '../../../utils/subtitleCleaner';
import { stitchSubtitleSentences } from '../../../utils/subtitleSentenceStitcher';
import { extractVideoNameFromUrl, formatSrtTimestamp } from '../utils/subtitleSearchUtils';
import { parseSRT } from '../../../utils/srtParser';
import { debugLog, debugError } from '../../../utils/debug';
import { Subtitle } from '../types';

export interface UseVideoSubtitlesParams {
    videoUrl: string;
    videoId: string | null;
    videoRef: React.RefObject<HTMLVideoElement | null>;
    youtubePlayerRef: React.MutableRefObject<any>;
    duration: number;
    setCurrentTime: (time: number) => void;
    setProgress: (progress: number) => void;
    isOnboardingMode?: boolean;
    onSubtitleSelect?: () => void;
    /** Sends the file to the library and answers whether it is there now. */
    onSubtitleUpload?: (file: File) => Promise<boolean>;
    showNotification: (message: string) => void;
    fetchDictionaryItemsForCards: (resourceId?: string, force?: boolean) => Promise<void>;
}

const ownSubtitlesKey = (videoId: string) => `ownSubtitles:${videoId}`;

/** The file the visitor chose for this YouTube video earlier in the same tab. */
function readOwnSubtitles(videoId: string): { name: string; cues: Subtitle[] } | null {
    try {
        const own = JSON.parse(sessionStorage.getItem(ownSubtitlesKey(videoId)) || 'null');
        return Array.isArray(own?.cues) && own.cues.length > 0 ? own : null;
    } catch {
        return null;
    }
}

export const useVideoSubtitles = ({
    videoUrl,
    videoId,
    videoRef,
    youtubePlayerRef,
    duration,
    setCurrentTime,
    setProgress,
    isOnboardingMode = false,
    onSubtitleSelect,
    onSubtitleUpload,
    showNotification,
    fetchDictionaryItemsForCards,
}: UseVideoSubtitlesParams) => {
    const sanitizeSubtitles = useCallback((subs: Subtitle[] | any[] | null): Subtitle[] | null => {
        if (!subs || !Array.isArray(subs)) return null;
        const cleaned = subs.map(sub => ({
            ...sub,
            text: cleanSubtitleText(sub.text || '')
        }));
        return stitchSubtitleSentences(cleaned);
    }, []);

    const [subtitlesForVideo, setSubtitlesForVideo] = useState<Subtitle[] | null>(
        sessionStorage.getItem('subtitles') ? sanitizeSubtitles(JSON.parse(sessionStorage.getItem('subtitles')!)) : null
    );

    const [fileName, setFileName] = useState<string>('');
    const [videoFileName, setVideoFileName] = useState<string>('');
    const [selectedSubtitle, setSelectedSubtitle] = useState<string | null>(null);
    const [currentCue, setCurrentCue] = useState<Subtitle | null>(null);
    const [delay, setDelay] = useState<number>(0);
    const [showSubtitles, setShowSubtitles] = useState(true);
    const [blurSubtitles, setBlurSubtitles] = useState<boolean>(() => !isOnboardingMode);
    const effectiveBlur = blurSubtitles;
    const effectiveDelay = delay;
    const [isYoutubeSubsLoading, setIsYoutubeSubsLoading] = useState(false);
    const [youtubeSubsStatus, setYoutubeSubsStatus] = useState<'idle' | 'loading' | 'ready' | 'no_track' | 'transient_error' | 'processing_error'>('idle');
    const [youtubeSubsMessage, setYoutubeSubsMessage] = useState<string | null>(null);
    const subtitleRequest = useRef(0);
    const upload = useRef(0);
    const subtitleInputRef = useRef<HTMLInputElement>(null);

    const handleDelayChange = useCallback((newDelay: number) => {
        setDelay(newDelay);
    }, []);

    const getResourceName = useCallback((): string => {
        if (videoId) {
            return `yt:${videoId}`;
        }
        if (videoFileName) {
            const cleaned = videoFileName.replace(/\.(mp4|mkv|avi|mov|wmv|flv|webm)$/i, '.srt');
            return cleaned;
        }
        return fileName || '';
    }, [videoId, videoFileName, fileName]);

    const handleSubtitleClick = useCallback(async (subtitleName: string) => {
        const request = ++subtitleRequest.current;
        setIsYoutubeSubsLoading(false);
        try {
            sessionStorage.removeItem('youtubeSubtitleId');
            sessionStorage.setItem('subtitleName', subtitleName);

            // Fast-path: reuse cached subtitles if exact file is already in sessionStorage
            let data: unknown[] | null = null;
            const cachedName = sessionStorage.getItem('cachedSubtitleName');
            const cachedRaw = sessionStorage.getItem('videoSubtitles');
            if (cachedName === subtitleName && cachedRaw) {
                try {
                    const parsed = JSON.parse(cachedRaw);
                    if (Array.isArray(parsed) && parsed.length > 0) {
                        data = parsed;
                    }
                } catch {
                    // fallback to network fetch
                }
            }

            if (!data) {
                data = await SubtitleService.fetchSubtitlesForVideo(subtitleName);
                if (request !== subtitleRequest.current) return;
                sessionStorage.setItem('cachedSubtitleName', subtitleName);
            }

            const sanitized = sanitizeSubtitles(data);
            setSubtitlesForVideo(sanitized);
            sessionStorage.setItem('videoSubtitles', JSON.stringify(sanitized || data));

            if (Array.isArray(data) && data.length > 0) {
                setFileName((data[0] as any).name);
            }

            if (typeof window !== 'undefined' && window.URL && typeof window.URL.createObjectURL === 'function') {
                setSelectedSubtitle(URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'text/vtt' })));
            }

            await fetchDictionaryItemsForCards();
            if (request !== subtitleRequest.current) return;

            if (onSubtitleSelect) {
                onSubtitleSelect();
            }
        } catch (error) {
            debugError('Error loading subtitles:', error);
        }
    }, [sanitizeSubtitles, fetchDictionaryItemsForCards, onSubtitleSelect]);

    // YouTube 100ms interval for progress and time tracking
    useEffect(() => {
        let interval: NodeJS.Timeout;
        if (videoId && youtubePlayerRef.current) {
            interval = setInterval(() => {
                try {
                    if (youtubePlayerRef.current && typeof youtubePlayerRef.current.unloadModule === 'function') {
                        youtubePlayerRef.current.unloadModule("captions");
                    }
                } catch {}

                if (youtubePlayerRef.current && typeof youtubePlayerRef.current.getCurrentTime === 'function') {
                    const currentTime = youtubePlayerRef.current.getCurrentTime();
                    const durationVal = youtubePlayerRef.current.getDuration ? youtubePlayerRef.current.getDuration() : duration;
                    if (durationVal) {
                        setCurrentTime(currentTime);
                        setProgress((currentTime / durationVal) * 100);
                        sessionStorage.setItem('videoCurrentTime', currentTime.toString());
                    }
                }
            }, 100);
        }
        return () => {
            if (interval) clearInterval(interval);
        };
    }, [videoId, youtubePlayerRef, duration, setCurrentTime, setProgress]);

    // Extract video filename
    useEffect(() => {
        if (videoId) return;

        let vName = sessionStorage.getItem('videoFileName');
        if (!vName && videoUrl) {
            vName = extractVideoNameFromUrl(videoUrl);
        }
        if (vName) {
            setVideoFileName(vName);
        }
    }, [videoUrl, videoId]);

    const loadYoutubeSubtitles = useCallback(async (id: string) => {
        const request = ++subtitleRequest.current;
        try {
            setCurrentCue(null);
            setSubtitlesForVideo([]);
            setIsYoutubeSubsLoading(true);
            setYoutubeSubsStatus('loading');
            setYoutubeSubsMessage(null);

            const res = typeof SubtitleService.fetchSubtitlesForYoutubeWithStatus === 'function'
                ? await SubtitleService.fetchSubtitlesForYoutubeWithStatus(id)
                : await SubtitleService.fetchSubtitlesForYoutube(id).then((cues) => ({
                    status: (Array.isArray(cues) && cues.length > 0 ? 'ready' : 'no_track') as 'ready' | 'no_track',
                    source: 'youtube' as const,
                    subtitles: cues,
                    retryable: false,
                    message: undefined,
                }));

            if (request !== subtitleRequest.current) return;
            if (res.status === 'ready') {
                const sanitized = sanitizeSubtitles(res.subtitles);
                setSubtitlesForVideo(sanitized);
                setYoutubeSubsStatus('ready');
                setYoutubeSubsMessage(null);
                const name = res.subtitles[0]?.name || id;
                setFileName(name);
                try {
                    sessionStorage.setItem('videoSubtitles', JSON.stringify(sanitized));
                    sessionStorage.setItem('subtitleName', name);
                    sessionStorage.setItem('youtubeSubtitleId', id);
                    sessionStorage.removeItem('cachedSubtitleName');
                } catch { /* Captions remain usable without a cache. */ }
                try {
                    await fetchDictionaryItemsForCards(`yt:${id}`);
                } catch (error) {
                    debugError('Could not load dictionary for captions:', error);
                }
                if (request !== subtitleRequest.current) return;
                if (onSubtitleSelect) {
                    onSubtitleSelect();
                }
            } else {
                setSubtitlesForVideo([]);
                setYoutubeSubsStatus(res.status);
                setYoutubeSubsMessage(res.message || null);
                if (res.status === 'transient_error' || res.status === 'processing_error') {
                    showNotification(res.message || 'Failed to load YouTube subtitles.');
                }
            }
        } catch (error) {
            if (request !== subtitleRequest.current) return;
            debugError('Error loading YouTube subtitles:', error);
            setSubtitlesForVideo([]);
            setYoutubeSubsStatus('transient_error');
            setYoutubeSubsMessage('Temporarily unable to load subtitles. Please try again.');
            showNotification('Failed to load YouTube subtitles.');
        } finally {
            if (request === subtitleRequest.current) setIsYoutubeSubsLoading(false);
        }
    }, [sanitizeSubtitles, fetchDictionaryItemsForCards, onSubtitleSelect, showNotification]);

    const retryYoutubeSubtitles = useCallback(() => {
        if (videoId && !isYoutubeSubsLoading) {
            void loadYoutubeSubtitles(videoId);
        }
    }, [videoId, isYoutubeSubsLoading, loadYoutubeSubtitles]);

    const source = videoId || videoUrl;
    useEffect(() => () => { subtitleRequest.current++; }, [source]);

    // Auto-fetch YouTube subtitles
    useEffect(() => {
        setCurrentCue(null);
        setFileName('');
        setSelectedSubtitle(null);
        setYoutubeSubsMessage(null);
        if (videoId) {
            const storedSubs = sessionStorage.getItem('videoSubtitles');
            const storedSubtitleName = sessionStorage.getItem('subtitleName');
            const isSameVideo = sessionStorage.getItem('youtubeSubtitleId') === videoId;
            setIsYoutubeSubsLoading(false);

            if (storedSubs && storedSubtitleName && isSameVideo) {
                let data: unknown;
                try { data = JSON.parse(storedSubs); } catch { /* Refetch malformed cache. */ }
                if (Array.isArray(data) && data.length > 0) {
                    setSubtitlesForVideo(sanitizeSubtitles(data));
                    setYoutubeSubsStatus('ready');
                    setYoutubeSubsMessage(null);
                    setFileName((data[0] as any).name || videoId);
                    if (typeof window !== 'undefined' && window.URL && typeof window.URL.createObjectURL === 'function') {
                        setSelectedSubtitle(URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'text/vtt' })));
                    }

                    if (onSubtitleSelect) {
                        onSubtitleSelect();
                    }
                    return;
                }
            }
            sessionStorage.removeItem('youtubeSubtitleId');
            sessionStorage.removeItem('videoSubtitles');
            sessionStorage.removeItem('subtitleName');
            const own = readOwnSubtitles(videoId);
            if (own) {
                setSubtitlesForVideo(own.cues);
                setYoutubeSubsStatus('ready');
                setFileName(own.name);
                return;
            }
            void loadYoutubeSubtitles(videoId);
        } else {
            setIsYoutubeSubsLoading(false);
            setYoutubeSubsStatus('idle');
            if (sessionStorage.getItem('youtubeSubtitleId')) {
                sessionStorage.removeItem('youtubeSubtitleId');
                sessionStorage.removeItem('videoSubtitles');
                sessionStorage.removeItem('subtitleName');
                setSubtitlesForVideo([]);
                return;
            }
            const storedSubtitleName = sessionStorage.getItem('subtitleName');
            if (storedSubtitleName) {
                handleSubtitleClick(storedSubtitleName);
            }
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [source]);

    // Embedded / local subtitles event listener
    useEffect(() => {
        const handleLocalSubtitlesLoaded = async (event: Event) => {
            const customEvent = event as CustomEvent<SubDLSubtitle[]>;
            const subtitles = customEvent.detail;
            if (subtitles && subtitles.length > 0) {
                const request = ++subtitleRequest.current;
                setIsYoutubeSubsLoading(false);
                const firstSub = subtitles[0];
                try {
                    debugLog('Auto-loading embedded subtitle:', firstSub.name);
                    const text = await SubtitleService.fetchSubtitleFileContent(firstSub.url);
                    if (request !== subtitleRequest.current) return;
                    const parsed = parseSRT(text, firstSub.name);
                    sessionStorage.removeItem('youtubeSubtitleId');
                    sessionStorage.removeItem('cachedSubtitleName');

                    setSubtitlesForVideo(sanitizeSubtitles(parsed));
                    setFileName(firstSub.name);
                    sessionStorage.setItem('subtitleName', firstSub.name);
                    sessionStorage.setItem('videoSubtitles', JSON.stringify(parsed));

                    const vttContent = 'WEBVTT\n\n' + parsed.map((s, i) => {
                        return `${i + 1}\n${formatSrtTimestamp(s.startTimeMs)} --> ${formatSrtTimestamp(s.endTimeMs)}\n${s.text}\n`;
                    }).join('\n');

                    if (typeof window !== 'undefined' && window.URL && typeof window.URL.createObjectURL === 'function') {
                        const vttBlob = new Blob([vttContent], { type: 'text/vtt' });
                        setSelectedSubtitle(URL.createObjectURL(vttBlob));
                    }

                    debugLog(`Loaded embedded subtitles: ${firstSub.name}`);
                } catch (err) {
                    debugError('Failed to load embedded subtitle:', err);
                }
            }
        };

        window.addEventListener('localSubtitlesLoaded', handleLocalSubtitlesLoaded as EventListener);
        return () => window.removeEventListener('localSubtitlesLoaded', handleLocalSubtitlesLoaded as EventListener);
    }, [sanitizeSubtitles]);

    // Subtitle synchronization tick
    const updateSubtitles = useCallback(async () => {
        let currentTime = 0;
        if (videoId && youtubePlayerRef.current) {
            currentTime = await youtubePlayerRef.current.getCurrentTime();
        } else if (videoRef.current) {
            currentTime = videoRef.current.currentTime;
        }

        if (Array.isArray(subtitlesForVideo) && subtitlesForVideo.length > 0) {
            const delayedTime = (currentTime + effectiveDelay) * 1000;
            const subtitle = subtitlesForVideo.find(
                (sub) => delayedTime >= sub.startTimeMs && delayedTime <= sub.endTimeMs
            );
            setCurrentCue(subtitle ?? null);
        }
    }, [videoId, youtubePlayerRef, videoRef, subtitlesForVideo, effectiveDelay]);

    useEffect(() => {
        const intervalId = setInterval(updateSubtitles, 100);
        return () => clearInterval(intervalId);
    }, [updateSubtitles]);

    /** A YouTube video is not in the library, so its subtitles stay in this tab and are not sent anywhere. */
    const showOwnSubtitles = useCallback(async (id: string, file: File) => {
        const request = ++subtitleRequest.current;
        setIsYoutubeSubsLoading(false);
        try {
            const text = await new Promise<string>((resolve, reject) => {
                const reader = new FileReader();
                reader.onload = () => resolve(String(reader.result));
                reader.onerror = () => reject(reader.error);
                reader.readAsText(file);
            });
            if (request !== subtitleRequest.current) return;
            const own = sanitizeSubtitles(parseSRT(text, file.name));
            if (!own?.length) throw new Error('No subtitles in the file');
            setSubtitlesForVideo(own);
            setYoutubeSubsStatus('ready');
            setYoutubeSubsMessage(null);
            setFileName(file.name);
            try {
                // Under a key of its own: the page clears the shared ones when it is reloaded or another video is chosen.
                sessionStorage.setItem(ownSubtitlesKey(id), JSON.stringify({ name: file.name, cues: own }));
            } catch { /* The subtitles remain usable without a cache. */ }
        } catch (error) {
            if (request !== subtitleRequest.current) return;
            debugError('Could not read the subtitle file:', error);
            showNotification('Failed to upload subtitles. Please check the file format and try again.');
        }
    }, [sanitizeSubtitles, showNotification]);

    /** A file of the visitor's own video goes to the library and is shown at once, as if it was chosen in the list. */
    const uploadAndShow = useCallback(async (file: File, send: (file: File) => Promise<boolean>) => {
        const current = ++upload.current;
        const request = subtitleRequest.current;
        if (!await send(file)) return;
        // Meanwhile another file, other subtitles or another video were chosen.
        if (current !== upload.current || request !== subtitleRequest.current) return;
        // The library may have held an older file with this name.
        sessionStorage.removeItem('cachedSubtitleName');
        await handleSubtitleClick(file.name);
    }, [handleSubtitleClick]);

    const handleSubtitleUploadEvent = useCallback((event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (!file) return;
        if (videoId) void showOwnSubtitles(videoId, file);
        else if (onSubtitleUpload) void uploadAndShow(file, onSubtitleUpload);
        else return;
        if (subtitleInputRef.current) {
            subtitleInputRef.current.value = '';
        }
    }, [videoId, showOwnSubtitles, uploadAndShow, onSubtitleUpload]);

    return {
        subtitlesForVideo,
        setSubtitlesForVideo,
        currentSubtitle: currentCue?.text ?? null,
        currentCueStartMs: currentCue?.startTimeMs,
        selectedSubtitle,
        setSelectedSubtitle,
        fileName,
        setFileName,
        videoFileName,
        setVideoFileName,
        delay,
        setDelay,
        handleDelayChange,
        showSubtitles,
        setShowSubtitles,
        blurSubtitles,
        setBlurSubtitles,
        effectiveBlur,
        effectiveDelay,
        isYoutubeSubsLoading,
        youtubeSubsStatus,
        youtubeSubsMessage,
        retryYoutubeSubtitles,
        sanitizeSubtitles,
        getResourceName,
        handleSubtitleClick,
        subtitleInputRef,
        handleSubtitleUploadEvent,
    };
};

import { createPortal } from 'react-dom';
import React, { useState, useRef, useEffect } from 'react';
import { useIntl } from 'react-intl';
import Lightbulb from 'lucide-react/dist/esm/icons/sparkles';
import GraduationCap from 'lucide-react/dist/esm/icons/graduation-cap';
import Eye from 'lucide-react/dist/esm/icons/eye';
import EyeOff from 'lucide-react/dist/esm/icons/eye-off';
import RotateCcw from 'lucide-react/dist/esm/icons/rotate-ccw';
import Volume1 from 'lucide-react/dist/esm/icons/volume-1';
import Volume2 from 'lucide-react/dist/esm/icons/volume-2';
import VolumeX from 'lucide-react/dist/esm/icons/volume-x';
import Maximize from 'lucide-react/dist/esm/icons/maximize';
import Minimize from 'lucide-react/dist/esm/icons/minimize';
import Play from 'lucide-react/dist/esm/icons/play';
import Pause from 'lucide-react/dist/esm/icons/pause';
import { ToggleSwitch } from '../../ui/ToggleSwitch';
import player from '../css/VideoPlayerPopover.module.css';
import room from '../room/PlayerRoom.module.css';

export interface VideoControlsOverlayProps {
    showControls: boolean;
    isPlaying: boolean;
    currentTime: number;
    duration: number;
    progress: number;
    volume: number;
    isMuted: boolean;
    isFullscreen: boolean;
    isMobile: boolean;
    showSubtitles: boolean;
    blurSubtitles: boolean;
    delay: number;
    skipSilence?: boolean;
    formatTime?: (seconds: number) => string;
    onVideoClick: () => void;
    onTogglePlayPause: () => void;
    onOpenGrammarIndex: () => void;
    onOpenLessonStudio: () => void;
    onToggleSubtitles: () => void;
    onToggleBlur: () => void;
    onDelayChange: (delaySeconds: number) => void;
    onRepeatCurrentSubtitle: () => void;
    onToggleSkipSilence?: () => void;
    onToggleMute: () => void;
    onVolumeChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
    onSeek: (e: React.MouseEvent<HTMLDivElement>) => void;
    onTouchSeek: (e: React.TouchEvent<HTMLDivElement>) => void;
    onSeekTo?: (seconds: number) => void;
    onToggleFullscreen: () => void;
    studyBar?: HTMLElement | null;
    /** The place under the video for the buttons and the timeline. Without it (full screen) they lie over the video. */
    deck?: HTMLElement | null;
    /** Where the phrases with saved words sound, in percent of the timeline. */
    marks?: readonly number[];
    hideTopControls?: boolean;
}

const defaultFormatTime = (timeInSeconds: number): string => {
    if (isNaN(timeInSeconds) || timeInSeconds < 0) return '0:00';
    const minutes = Math.floor(timeInSeconds / 60);
    const seconds = Math.floor(timeInSeconds % 60);
    return `${minutes}:${seconds < 10 ? '0' : ''}${seconds}`;
};

export const VideoControlsOverlay: React.FC<VideoControlsOverlayProps> = ({
    showControls,
    isPlaying,
    currentTime,
    duration,
    progress,
    volume,
    isMuted,
    isFullscreen,
    isMobile,
    showSubtitles,
    blurSubtitles,
    delay,
    skipSilence = false,
    formatTime = defaultFormatTime,
    onVideoClick,
    onTogglePlayPause,
    onOpenGrammarIndex,
    onOpenLessonStudio,
    onToggleSubtitles,
    onToggleBlur,
    onDelayChange,
    onRepeatCurrentSubtitle,
    onToggleSkipSilence,
    onToggleMute,
    onVolumeChange,
    onSeek,
    onTouchSeek,
    onSeekTo,
    onToggleFullscreen,
    studyBar,
    deck,
    marks = [],
    hideTopControls = false,
}) => {
    const styles = deck ? room : player;
    const intl = useIntl();
    const [isVolumeOpen, setIsVolumeOpen] = useState(false);
    const volumeControlRef = useRef<HTMLDivElement>(null);

    // 1:1 Apple-style Scrubber Direct Manipulation
    const [isScrubbing, setIsScrubbing] = useState(false);
    const [scrubPercent, setScrubPercent] = useState(0);
    const [scrubTime, setScrubTime] = useState(0);
    const seekBarWrapperRef = useRef<HTMLDivElement>(null);

    const getClientX = (e: React.PointerEvent<HTMLDivElement>): number => {
        if (typeof e.clientX === 'number' && !isNaN(e.clientX)) return e.clientX;
        if (e.nativeEvent && typeof (e.nativeEvent as any).clientX === 'number') return (e.nativeEvent as any).clientX;
        if (typeof (e as any).pageX === 'number') return (e as any).pageX;
        return 0;
    };

    const calculateSeekPos = (clientX?: number, targetEl?: HTMLElement | null): { time: number; percent: number } => {
        const el = targetEl || seekBarWrapperRef.current;
        if (!el || !duration) return { time: 0, percent: 0 };
        const rect = el.getBoundingClientRect();
        const width = rect.width || el.clientWidth || 1;
        const x = typeof clientX === 'number' ? clientX : 0;
        const pos = Math.max(0, Math.min(1, (x - rect.left) / width));
        const percent = pos * 100;
        const time = pos * duration;
        return { time, percent };
    };

    const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        if (typeof e.currentTarget.setPointerCapture === 'function') {
            try {
                e.currentTarget.setPointerCapture(e.pointerId);
            } catch { }
        }
        const { percent, time } = calculateSeekPos(getClientX(e), e.currentTarget);
        setIsScrubbing(true);
        setScrubPercent(percent);
        setScrubTime(time);
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
        if (!isScrubbing) return;
        const { percent, time } = calculateSeekPos(getClientX(e), e.currentTarget);
        setScrubPercent(percent);
        setScrubTime(time);
    };

    const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
        if (!isScrubbing) return;
        if (typeof e.currentTarget.releasePointerCapture === 'function') {
            try {
                e.currentTarget.releasePointerCapture(e.pointerId);
            } catch { }
        }
        const { time } = calculateSeekPos(getClientX(e), e.currentTarget);
        setIsScrubbing(false);
        if (onSeekTo) {
            onSeekTo(time);
        }
    };

    const handlePointerCancel = (e: React.PointerEvent<HTMLDivElement>) => {
        if (!isScrubbing) return;
        if (typeof e.currentTarget.releasePointerCapture === 'function') {
            try {
                e.currentTarget.releasePointerCapture(e.pointerId);
            } catch { }
        }
        setIsScrubbing(false);
    };

    useEffect(() => {
        if (!isVolumeOpen) return;
        const handleClickOutside = (e: MouseEvent | TouchEvent) => {
            if (volumeControlRef.current && !volumeControlRef.current.contains(e.target as Node)) {
                setIsVolumeOpen(false);
            }
        };
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                setIsVolumeOpen(false);
            }
        };
        document.addEventListener('pointerdown', handleClickOutside);
        document.addEventListener('keydown', handleKeyDown);
        return () => {
            document.removeEventListener('pointerdown', handleClickOutside);
            document.removeEventListener('keydown', handleKeyDown);
        };
    }, [isVolumeOpen]);
    // In the player room every tool has its text beside it, a hint would only repeat it.
    const tools = !hideTopControls && (
        <div className={styles.topControls} onClick={(e) => e.stopPropagation()}>
            <div className={styles.topControlsLeft}>
                {/* Space for title or replace button */}
            </div>
            <div className={styles.topControlsRight}>
                <button
                    type="button"
                    className={styles.controlButton}
                    onClick={onOpenGrammarIndex}
                    data-tip={deck ? undefined : intl.formatMessage({ id: 'grammar.title', defaultMessage: 'Grammar in this Video' })}
                    aria-label={intl.formatMessage({ id: 'grammar.title', defaultMessage: 'Grammar in this Video' })}
                >
                    <Lightbulb size={20} />
                    {deck && <span>{intl.formatMessage({ id: 'room.grammar', defaultMessage: 'Grammar' })}</span>}
                </button>
                {!isMobile && (
                    <button
                        type="button"
                        className={`${styles.controlButton} ${styles.desktopOnlyControl}`}
                        onClick={onOpenLessonStudio}
                        data-tip={deck ? undefined : intl.formatMessage({ id: 'player.lesson', defaultMessage: 'Teacher Studio / Lesson Builder' })}
                        aria-label={intl.formatMessage({ id: 'player.lesson', defaultMessage: 'Teacher Studio / Lesson Builder' })}
                    >
                        <GraduationCap size={20} />
                        {deck && <span>{intl.formatMessage({ id: 'room.lesson', defaultMessage: 'Make a lesson' })}</span>}
                    </button>
                )}
                <button
                    type="button"
                    className={`${styles.controlButton} ${!showSubtitles ? styles.mutedControlButton : ''}`}
                    onClick={onToggleSubtitles}
                    aria-label={showSubtitles ? intl.formatMessage({ id: 'player.hideSubtitles', defaultMessage: 'Hide subtitles' }) : intl.formatMessage({ id: 'player.showSubtitles', defaultMessage: 'Show subtitles' })}
                    aria-pressed={showSubtitles}
                    data-tip={deck ? undefined : showSubtitles ? intl.formatMessage({ id: 'player.hideSubtitles', defaultMessage: 'Hide subtitles' }) : intl.formatMessage({ id: 'player.showSubtitles', defaultMessage: 'Show subtitles' })}
                >
                    {showSubtitles ? <EyeOff size={20} /> : <Eye size={20} />}
                    {deck && <span>{intl.formatMessage({ id: 'room.subtitles', defaultMessage: 'Subtitles' })}</span>}
                </button>

                <div className={styles.featureTogglesGroup}>
                    {/* 1. Subtitle Blur Toggle */}
                    <ToggleSwitch
                        checked={blurSubtitles}
                        onChange={onToggleBlur}
                        label={deck
                            ? intl.formatMessage({ id: 'room.hide', defaultMessage: 'Hide phrases' })
                            : intl.formatMessage({ id: 'player.blur', defaultMessage: 'Blur' })}
                        size="sm"
                        title={blurSubtitles ? intl.formatMessage({ id: 'player.blurOn', defaultMessage: 'Subtitles blurred (Listening practice active) — click to show plain' }) : intl.formatMessage({ id: 'player.blurOff', defaultMessage: 'Blur subtitles (Listening practice)' })}
                        ariaLabel={intl.formatMessage({ id: 'player.blurLabel', defaultMessage: 'Toggle blur subtitles' })}
                    />

                    {/* 2. Subtitle Delay Toggle */}
                    <ToggleSwitch
                        checked={delay === -2}
                        onChange={() => onDelayChange(delay === -2 ? 0 : -2)}
                        label={deck ? intl.formatMessage({ id: 'room.delay', defaultMessage: '2 s later' }) : delay === -2 ? intl.formatMessage({ id: 'player.delayShort', defaultMessage: '-2s' }) : intl.formatMessage({ id: 'player.delay', defaultMessage: 'Delay' })}
                        size="sm"
                        title={delay === -2 ? intl.formatMessage({ id: 'player.delayOn', defaultMessage: 'Subtitle delay: -2s active — click for 0s' }) : intl.formatMessage({ id: 'player.delayOff', defaultMessage: 'Delay subtitles by 2s (Listening practice)' })}
                        ariaLabel={intl.formatMessage({ id: 'player.delayLabel', defaultMessage: 'Toggle subtitle delay -2s' })}
                    />

                    {/* 3. Speed up during silent gaps without subtitles */}
                    {onToggleSkipSilence && (
                        <ToggleSwitch
                            checked={skipSilence}
                            onChange={onToggleSkipSilence}
                            label={deck
                                ? intl.formatMessage({ id: 'room.gap', defaultMessage: 'Shorter pauses' })
                                : intl.formatMessage({ id: 'player.gap', defaultMessage: '2x Gap' })}
                            size="sm"
                            title={skipSilence ? intl.formatMessage({ id: 'player.gapOn', defaultMessage: '2x silence speed-up active — click to disable' }) : intl.formatMessage({ id: 'player.gapOff', defaultMessage: 'Speed up to 2x during gaps without subtitles' })}
                            ariaLabel={intl.formatMessage({ id: 'player.gapLabel', defaultMessage: 'Toggle 2x speed during silent gaps' })}
                        />
                    )}
                </div>

                {/* 4. Repeat Subtitle 3x */}
                <button
                    type="button"
                    className={styles.quickPillButton}
                    onClick={onRepeatCurrentSubtitle}
                    data-tip={deck ? undefined : intl.formatMessage({ id: 'player.repeat', defaultMessage: 'Repeat current subtitle 3 times' })}
                    aria-label={intl.formatMessage({ id: 'player.repeatLabel', defaultMessage: 'Repeat subtitle 3 times' })}
                >
                    <RotateCcw size={deck ? 20 : 13} />
                    <span>{deck ? intl.formatMessage({ id: 'room.repeat', defaultMessage: 'Phrase 3 times' }) : '3x'}</span>
                </button>
            </div>
        </div>
    );
    const playLabel = isPlaying ? intl.formatMessage({ id: 'player.pause', defaultMessage: 'Pause' }) : intl.formatMessage({ id: 'player.play', defaultMessage: 'Play' });
    const playTitle = isPlaying ? intl.formatMessage({ id: 'player.pauseKey', defaultMessage: 'Pause (Space)' }) : intl.formatMessage({ id: 'player.playKey', defaultMessage: 'Play (Space)' });
    const volumeControl = !isMobile && (
            <div
                className={`${styles.volumeControl} ${styles.desktopOnlyControl}`}
                ref={volumeControlRef}
            >
                <button
                    type="button"
                    className={`${styles.controlButton} ${isVolumeOpen ? styles.activeControlButton : ''}`}
                    onClick={() => setIsVolumeOpen((prev) => !prev)}
                    aria-label={isMuted ? intl.formatMessage({ id: 'player.unmute', defaultMessage: 'Unmute' }) : intl.formatMessage({ id: 'player.volume', defaultMessage: 'Volume' })}
                    data-tip={isMuted ? intl.formatMessage({ id: 'player.unmute', defaultMessage: 'Unmute' }) : intl.formatMessage({ id: 'player.volume', defaultMessage: 'Volume' })}
                >
                    {isMuted || volume === 0 ? (
                        <VolumeX size={21} />
                    ) : volume > 0.5 ? (
                        <Volume2 size={21} />
                    ) : (
                        <Volume1 size={21} />
                    )}
                </button>

                {isVolumeOpen && (
                    <div
                        className={styles.horizontalVolumeDrawer}
                        onClick={(e) => e.stopPropagation()}
                    >
                        <input
                            type="range"
                            min="0"
                            max="1"
                            step="0.05"
                            value={isMuted ? 0 : volume}
                            onChange={onVolumeChange}
                            className={styles.horizontalVolumeSlider}
                            aria-label={intl.formatMessage({ id: 'player.volumeSlider', defaultMessage: 'Volume slider' })}
                        />
                        <span className={styles.volumePercentageText}>
                            {isMuted || volume === 0 ? '0%' : `${Math.round(volume * 100)}%`}
                        </span>
                        <button
                            type="button"
                            className={styles.volumeMuteMiniButton}
                            onClick={onToggleMute}
                            aria-label={isMuted ? intl.formatMessage({ id: 'player.unmute', defaultMessage: 'Unmute' }) : intl.formatMessage({ id: 'player.mute', defaultMessage: 'Mute' })}
                            data-tip={isMuted ? intl.formatMessage({ id: 'player.unmute', defaultMessage: 'Unmute' }) : intl.formatMessage({ id: 'player.mute', defaultMessage: 'Mute' })}
                        >
                            {isMuted || volume === 0 ? <VolumeX size={14} /> : <Volume2 size={14} />}
                        </button>
                    </div>
                )}
            </div>
        );
    const fullscreenButton = (
        <button
            type="button"
            className={styles.controlButton}
            onClick={onToggleFullscreen}
            aria-label={isFullscreen ? intl.formatMessage({ id: 'player.exitFullscreen', defaultMessage: 'Exit fullscreen' }) : intl.formatMessage({ id: 'player.fullscreen', defaultMessage: 'Enter fullscreen' })}
            data-tip={isFullscreen ? intl.formatMessage({ id: 'player.exitFullscreen', defaultMessage: 'Exit fullscreen' }) : intl.formatMessage({ id: 'player.fullscreen', defaultMessage: 'Enter fullscreen' })}
        >
            {isFullscreen ? <Minimize size={21} /> : <Maximize size={21} />}
        </button>
    );
    const timeline = (
        <div className={styles.timelineRow}>
            <div className={styles.timeCurrent}>
                {formatTime(currentTime)}
            </div>
            <div
                ref={seekBarWrapperRef}
                className={`${styles.seekBarWrapper} ${isScrubbing ? styles.scrubbing : ''}`}
                role="slider"
                tabIndex={0}
                aria-label={intl.formatMessage({ id: 'player.seek', defaultMessage: 'Seek video timeline' })}
                aria-valuemin={0}
                aria-valuemax={Math.round(duration || 100)}
                aria-valuenow={Math.round(currentTime || 0)}
                onKeyDown={(e) => {
                    if (!onSeekTo || !duration) return;
                    if (e.key === 'ArrowRight') {
                        e.preventDefault();
                        onSeekTo(Math.min(duration, (currentTime || 0) + 5));
                    } else if (e.key === 'ArrowLeft') {
                        e.preventDefault();
                        onSeekTo(Math.max(0, (currentTime || 0) - 5));
                    }
                }}
                onClick={onSeek}
                onTouchStart={onTouchSeek}
                onTouchMove={onTouchSeek}
                onTouchEnd={onTouchSeek}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerCancel}
            >
                {isScrubbing && (
                    <div
                        className={styles.scrubBadge}
                        style={{ left: `${scrubPercent}%` }}
                    >
                        {formatTime(scrubTime)}
                    </div>
                )}
                <div className={styles.seekBar}>
                    <div
                        className={styles.seekBarProgress}
                        style={{ width: `${isScrubbing ? scrubPercent : progress}%` }}
                    />
                    {marks.map(place => <span key={place} className={styles.mark} style={{ left: `${place}%` }} aria-hidden="true" />)}
                </div>
            </div>
            <div className={styles.timeDuration}>
                {formatTime(duration)}
            </div>
            {deck && volumeControl}
            {deck && fullscreenButton}
        </div>
    );

    if (deck) {
        return (
            <>
                {studyBar && createPortal(tools, studyBar)}
                {createPortal(
                    <>
                        <button type="button" className={room.cube} data-playing={isPlaying} aria-label={playLabel} data-tip={playTitle}
                            onClick={(e) => { e.stopPropagation(); onTogglePlayPause(); }}>
                            <span className={room.solid}>
                                <span className={room.front}><Play fill="currentColor" strokeWidth={0} /></span>
                                <span className={room.hidden}><Pause fill="currentColor" strokeWidth={0} /></span>
                                <span className={room.back} />
                                <span className={room.rear} />
                                <span className={room.cap} />
                            </span>
                        </button>
                        <div className={room.time} onClick={(e) => e.stopPropagation()}>{timeline}</div>
                    </>, deck)}
            </>
        );
    }

    return (
        <div
            className={`${styles.controlsOverlay} ${showControls ? styles.visible : ''}`}
            onClick={e => { e.stopPropagation(); onVideoClick(); }}
        >
            {studyBar ? createPortal(tools, studyBar) : tools}

            {/* 3. BOTTOM CONTROLS (Netflix-style edge-to-edge two-row layout) */}
            <div className={styles.bottomControls} onClick={(e) => e.stopPropagation()}>
                {timeline}

                <div className={styles.transportRow}>
                    <div className={styles.transportLeft}>
                        <button type="button" className={styles.controlButton} onClick={onTogglePlayPause} aria-label={playLabel} data-tip={playTitle}>
                            {isPlaying ? <Pause size={22} fill="currentColor" /> : <Play size={22} fill="currentColor" />}
                        </button>
                        {volumeControl}
                    </div>

                    <div className={styles.transportRight}>{fullscreenButton}</div>
                </div>
            </div>
        </div>
    );
};

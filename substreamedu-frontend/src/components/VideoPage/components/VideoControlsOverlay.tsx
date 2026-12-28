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
import { RotateCw } from 'lucide-react';
import { ToggleSwitch } from '../../ui/ToggleSwitch';
import player from '../css/VideoPlayerPopover.module.css';
import room from '../room/PlayerRoom.module.css';
import transport from '../room/Transport.module.css';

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
    hasTrack?: boolean;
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
    hasTrack = true,
}) => {
    const styles = deck ? room : player;
    const intl = useIntl();
    const [keyboardFocus, setKeyboardFocus] = useState(false);
    const [isVolumeOpen, setIsVolumeOpen] = useState(false);
    const volumeControlRef = useRef<HTMLDivElement>(null);
    const soundButton = useRef<HTMLButtonElement>(null);
    const canSeek = Number.isFinite(duration) && duration > 0;
    const jump = (seconds: number) => {
        if (canSeek) onSeekTo?.(Math.max(0, Math.min(duration, currentTime + seconds)));
    };

    // During a drag only the preview moves. Commit the final position once, on release.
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
        if (!canSeek || e.isPrimary === false || (e.button !== 0 && e.pointerType === 'mouse')) return;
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
                soundButton.current?.focus();
            }
        };
        document.addEventListener('pointerdown', handleClickOutside);
        document.addEventListener('keydown', handleKeyDown);
        return () => {
            document.removeEventListener('pointerdown', handleClickOutside);
            document.removeEventListener('keydown', handleKeyDown);
        };
    }, [isVolumeOpen]);
    const actions = (
        <>
            {(!deck || hasTrack) && <button
                type="button"
                className={styles.controlButton}
                onClick={onOpenGrammarIndex}
                data-tip={deck ? undefined : intl.formatMessage({ id: 'grammar.title', defaultMessage: 'Grammar in this Video' })}
                aria-label={intl.formatMessage({ id: 'grammar.title', defaultMessage: 'Grammar in this Video' })}
            >
                <Lightbulb size={20} aria-hidden="true" />
                {deck && <span>{intl.formatMessage({ id: 'room.grammar', defaultMessage: 'Grammar' })}</span>}
            </button>}
            {!isMobile && (
                <button
                    type="button"
                    className={`${styles.controlButton} ${styles.desktopOnlyControl}`}
                    onClick={onOpenLessonStudio}
                    data-tip={deck ? undefined : intl.formatMessage({ id: 'player.lesson', defaultMessage: 'Teacher Studio / Lesson Builder' })}
                    aria-label={intl.formatMessage({ id: 'player.lesson', defaultMessage: 'Teacher Studio / Lesson Builder' })}
                >
                    <GraduationCap size={20} aria-hidden="true" />
                    {deck && <span>{intl.formatMessage({ id: 'room.lesson', defaultMessage: 'Make a lesson' })}</span>}
                </button>
            )}
        </>
    );
    const tools = !hideTopControls && (
        <div className={styles.topControls} onClick={(e) => e.stopPropagation()}>
            {!deck && <div className={styles.topControlsLeft} />}
            <div className={styles.topControlsRight}>
                {!deck && actions}
                {(!deck || hasTrack) && <>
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
                </>}
                {deck && actions}
            </div>
        </div>
    );
    const playLabel = isPlaying ? intl.formatMessage({ id: 'player.pause', defaultMessage: 'Pause' }) : intl.formatMessage({ id: 'player.play', defaultMessage: 'Play' });
    const playTitle = isPlaying ? intl.formatMessage({ id: 'player.pauseKey', defaultMessage: 'Pause (Space)' }) : intl.formatMessage({ id: 'player.playKey', defaultMessage: 'Play (Space)' });
    const track = deck ? transport : player;
    const volumeControl = !isMobile && (
            <div
                className={`${track.volumeControl} ${track.desktopOnlyControl}`}
                ref={volumeControlRef}
            >
                <button
                    type="button"
                    className={`${track.controlButton} ${isVolumeOpen ? track.activeControlButton : ''}`}
                    ref={soundButton}
                    aria-expanded={isVolumeOpen}
                    onClick={() => setIsVolumeOpen((prev) => !prev)}
                    aria-label={intl.formatMessage({ id: 'player.volume', defaultMessage: 'Volume' })}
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
                        className={track.horizontalVolumeDrawer}
                        onClick={(e) => e.stopPropagation()}
                    >
                        <input
                            type="range"
                            min="0"
                            max="1"
                            step="0.05"
                            value={isMuted ? 0 : volume}
                            onChange={onVolumeChange}
                            className={track.horizontalVolumeSlider}
                            aria-label={intl.formatMessage({ id: 'player.volumeSlider', defaultMessage: 'Volume slider' })}
                        />
                        <span className={track.volumePercentageText}>
                            {isMuted || volume === 0 ? '0%' : `${Math.round(volume * 100)}%`}
                        </span>
                        <button
                            type="button"
                            className={track.volumeMuteMiniButton}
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
            className={track.controlButton}
            onClick={onToggleFullscreen}
            aria-label={isFullscreen ? intl.formatMessage({ id: 'player.exitFullscreen', defaultMessage: 'Exit fullscreen' }) : intl.formatMessage({ id: 'player.fullscreen', defaultMessage: 'Enter fullscreen' })}
            data-tip={isFullscreen ? intl.formatMessage({ id: 'player.exitFullscreen', defaultMessage: 'Exit fullscreen' }) : intl.formatMessage({ id: 'player.fullscreen', defaultMessage: 'Enter fullscreen' })}
        >
            {isFullscreen ? <Minimize size={21} /> : <Maximize size={21} />}
        </button>
    );
    const jumpButton = (backward: boolean) => {
        const label = backward
            ? intl.formatMessage({ id: 'room.rewind', defaultMessage: 'Back 5 seconds' })
            : intl.formatMessage({ id: 'room.forward', defaultMessage: 'Forward 5 seconds' });
        const Icon = backward ? RotateCcw : RotateCw;
        return <button type="button" className={room.jump} data-jump={backward ? 'back' : 'forward'}
            aria-label={label} data-tip={label} disabled={!canSeek}
            onClick={event => {
                event.stopPropagation();
                jump(backward ? -5 : 5);
            }}>
            <Icon size={28} strokeWidth={1.6} aria-hidden="true" /><span aria-hidden="true">5</span>
        </button>;
    };
    const shownTime = isScrubbing ? scrubTime : currentTime;
    const timeline = (
        <div className={track.timelineRow}>
            <div className={track.timeCurrent}>
                {formatTime(shownTime)}
            </div>
            <div
                ref={seekBarWrapperRef}
                className={`${track.seekBarWrapper} ${isScrubbing ? track.scrubbing : ''}`}
                role="slider"
                tabIndex={canSeek ? 0 : -1}
                aria-label={intl.formatMessage({ id: 'player.seek', defaultMessage: 'Seek video timeline' })}
                aria-valuemin={0}
                aria-disabled={!canSeek}
                aria-valuemax={canSeek ? Math.round(duration) : 0}
                aria-valuenow={canSeek ? Math.max(0, Math.min(Math.round(duration), Math.round(shownTime || 0))) : 0}
                aria-valuetext={canSeek ? `${formatTime(shownTime)} / ${formatTime(duration)}` : undefined}
                onKeyDown={event => {
                    if (!canSeek || !onSeekTo || event.altKey || event.ctrlKey || event.metaKey) return;
                    switch (event.key) {
                        case 'ArrowRight': case 'ArrowUp': jump(5); break;
                        case 'ArrowLeft': case 'ArrowDown': jump(-5); break;
                        case 'Home': onSeekTo(0); break;
                        case 'End': onSeekTo(duration); break;
                        default: return;
                    }
                    event.preventDefault();
                }}
                onClick={onSeekTo || !canSeek ? undefined : onSeek}
                onTouchStart={onSeekTo || !canSeek ? undefined : onTouchSeek}
                onTouchMove={onSeekTo || !canSeek ? undefined : onTouchSeek}
                onTouchEnd={onSeekTo || !canSeek ? undefined : onTouchSeek}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerCancel}
            >
                {isScrubbing && (
                    <div
                        className={track.scrubBadge}
                        style={{ left: `${scrubPercent}%` }}
                    >
                        {formatTime(scrubTime)}
                    </div>
                )}
                <div className={track.seekBar}>
                    <div
                        className={track.seekBarProgress}
                        style={{ width: `${isScrubbing ? scrubPercent : progress}%` }}
                    />
                    {marks.map(place => <span key={place} className={track.mark} style={{ left: `${place}%` }} aria-hidden="true" />)}
                </div>
            </div>
            <div className={track.timeDuration}>
                {canSeek ? formatTime(duration) : '–:–'}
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
                        {onSeekTo && <div className={room.jumps}>{jumpButton(true)}{jumpButton(false)}</div>}
                        <div className={transport.time} onClick={(e) => e.stopPropagation()}>{timeline}</div>
                    </>, deck)}
            </>
        );
    }

    return (
        <div
            className={`${styles.controlsOverlay} ${showControls || isScrubbing || isVolumeOpen || keyboardFocus ? styles.visible : ''}`}
            onFocus={event => setKeyboardFocus(event.target.matches(':focus-visible'))}
            onBlur={() => setKeyboardFocus(false)}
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

import { translateKnown } from '../../../locales/knownMessages';
import { useSubtitleTouch } from '../hooks/useSubtitleTouch';
import React, { useState, useRef, useEffect } from 'react';
import { useIntl } from 'react-intl';
import Lightbulb from 'lucide-react/dist/esm/icons/sparkles';
import { DetectedGrammarPoint } from '../../../utils/grammarDetector';
import { AnalyticsService } from '../../../services/AnalyticsService';
import { PhraseBar } from '../room/PhraseBar';
import player from '../css/VideoPlayerPopover.module.css';
import room from '../room/PlayerRoom.module.css';

export interface SubtitleOverlayProps {
    isFullscreen: boolean;
    showSubtitles: boolean;
    currentSubtitle: string | null;
    isLoadingSubtitles: boolean;
    hasNoSubtitlesForVideo: boolean;
    subtitleLoadStatus?: 'idle' | 'loading' | 'ready' | 'no_track' | 'transient_error' | 'processing_error';
    subtitleLoadMessage?: string | null;
    onRetrySubtitles?: () => void;
    onUploadSubtitles?: () => void;
    activeGrammarPoint: DetectedGrammarPoint | null;
    blurSubtitles: boolean;
    isMobile: boolean;
    isPopoverOpen: boolean;
    isLoadingTranslation: boolean;
    containerRef?: React.Ref<HTMLDivElement>;
    onTextSelection: () => void;
    onTouchSelection?: (text: string, range: Range) => void;
    onExploreGrammar: (point: DetectedGrammarPoint, sentence: string) => void;
    onPauseVideo: () => void;
    onPlayVideo: () => void;
    renderedSubtitle: React.ReactNode;
    showOnboardingPointer?: boolean;
    isOnboardingMode?: boolean;
    hasSelectedText?: boolean;
    /** Beside the screen the phrase stands on a solid bar; without it (full screen) it lies over the video. */
    bar?: {
        /** The phrase as plain text. */
        text: string;
        size: number;
        /** The translation, once the visitor has asked for it. */
        back: string;
        backLanguage?: string;
        turned: boolean;
    };
}

const PEEK_MS = 110;

export const SubtitleOverlay: React.FC<SubtitleOverlayProps> = ({
    isFullscreen,
    showSubtitles,
    currentSubtitle,
    isLoadingSubtitles,
    hasNoSubtitlesForVideo,
    subtitleLoadStatus,
    subtitleLoadMessage,
    onRetrySubtitles,
    onUploadSubtitles,
    activeGrammarPoint,
    blurSubtitles,
    isMobile,
    isPopoverOpen,
    isLoadingTranslation,
    containerRef,
    onTextSelection,
    onTouchSelection,
    onExploreGrammar,
    onPauseVideo,
    onPlayVideo,
    renderedSubtitle,
    showOnboardingPointer = false,
    isOnboardingMode = false,
    hasSelectedText = false,
    bar,
}) => {
    const intl = useIntl();
    const styles = bar ? room : player;
    const touch = useSubtitleTouch(onPauseVideo, onTouchSelection);
    const [isTouchRevealed, setIsTouchRevealed] = useState<boolean>(false);
    const touchRevealTimeoutRef = useRef<NodeJS.Timeout | null>(null);
    const [showDemoAnimation, setShowDemoAnimation] = useState<boolean>(true);
    const hintReportedRef = useRef<boolean>(false);

    const showHint = (showOnboardingPointer || isOnboardingMode) && !isPopoverOpen && !hasSelectedText && Boolean(currentSubtitle);

    useEffect(() => {
        if (showHint && !hintReportedRef.current) {
            hintReportedRef.current = true;
            AnalyticsService.trackOnboardingHintShown({ source: 'video_player' });
        }
    }, [showHint]);

    useEffect(() => {
        if (!isOnboardingMode && !showOnboardingPointer) {
            setShowDemoAnimation(false);
            return;
        }

        const handleInteraction = () => {
            setShowDemoAnimation(false);
        };

        window.addEventListener('mousemove', handleInteraction, { passive: true });
        window.addEventListener('mousedown', handleInteraction, { passive: true });
        window.addEventListener('touchstart', handleInteraction, { passive: true });

        // Max 2 cycles of 3.2s animation = 6.4s
        const timer = setTimeout(() => {
            setShowDemoAnimation(false);
        }, 6500);

        return () => {
            window.removeEventListener('mousemove', handleInteraction);
            window.removeEventListener('mousedown', handleInteraction);
            window.removeEventListener('touchstart', handleInteraction);
            clearTimeout(timer);
        };
    }, [isOnboardingMode, showOnboardingPointer]);

    useEffect(() => {
        setIsTouchRevealed(false);
        if (touchRevealTimeoutRef.current) {
            clearTimeout(touchRevealTimeoutRef.current);
        }
    }, [currentSubtitle]);

    useEffect(() => {
        return () => {
            if (touchRevealTimeoutRef.current) {
                clearTimeout(touchRevealTimeoutRef.current);
            }
        };
    }, []);

    const handleTouchStart = () => {
        if (blurSubtitles) {
            setIsTouchRevealed(true);
        }
    };

    const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
        e.stopPropagation();
        if (!onTouchSelection) onTextSelection();
        if (blurSubtitles) {
            const selection = window.getSelection();
            if (!selection || selection.toString().trim().length < 2) {
                setIsTouchRevealed(true);
                if (touchRevealTimeoutRef.current) clearTimeout(touchRevealTimeoutRef.current);
                touchRevealTimeoutRef.current = setTimeout(() => {
                    setIsTouchRevealed(false);
                }, 3500);
            }
        }
    };

    const handleSubtitleClick = () => {
        if (isMobile && blurSubtitles && !bar) {
            setIsTouchRevealed(true);
            if (touchRevealTimeoutRef.current) clearTimeout(touchRevealTimeoutRef.current);
            touchRevealTimeoutRef.current = setTimeout(() => {
                setIsTouchRevealed(false);
            }, 3500);
        }
    };

    // The mouse on its way from the video to the buttons crosses the bar, or the bar rises under a resting mouse: neither stops the video.
    const [isPeeking, setIsPeeking] = useState(false);
    const peekTimer = useRef(0);
    useEffect(() => () => window.clearTimeout(peekTimer.current), []);
    const startPeek = () => {
        if (isPeeking || peekTimer.current) return;
        peekTimer.current = window.setTimeout(() => {
            peekTimer.current = 0;
            setIsPeeking(true);
            onPauseVideo();
        }, PEEK_MS);
    };
    const endPeek = () => {
        window.clearTimeout(peekTimer.current);
        peekTimer.current = 0;
        if (!isPeeking) return;
        setIsPeeking(false);
        handleMouseLeave();
    };

    // The translation is closed and the mouse is no longer on the phrase: the video goes on by itself.
    const wasOpen = useRef(isPopoverOpen);
    const resume = useRef(() => {});
    resume.current = () => {
        window.getSelection()?.removeAllRanges();
        if (!isPeeking) onPlayVideo();
    };
    useEffect(() => {
        if (bar && wasOpen.current && !isPopoverOpen) resume.current();
        wasOpen.current = isPopoverOpen;
    }, [bar, isPopoverOpen]);

    const handleMouseLeave = () => {
        const selection = window.getSelection();
        if (!isPopoverOpen && !isLoadingTranslation && (!selection || selection.toString().trim().length === 0)) {
            onPlayVideo();
        }
    };

    const content = (
        <>
            {showDemoAnimation && (isOnboardingMode || showOnboardingPointer) && currentSubtitle && !isPopoverOpen && !hasSelectedText && (
                <div className={styles.selectionDemoOverlay} aria-hidden="true" data-testid="selection-demo-overlay">
                    <div className={styles.demoSelectionHighlight} />
                    <div className={styles.demoSelectionCursor}>
                        <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                            <path
                                d="M3 3l7.07 16.97 2.51-7.39 7.39-2.51L3 3z"
                                fill="var(--home-ink)"
                                stroke="var(--home-ink-inverse)"
                                strokeWidth="1.5"
                            />
                        </svg>
                    </div>
                </div>
            )}

            {isLoadingSubtitles || subtitleLoadStatus === 'loading' ? (
                <div className={styles.youtubeLoadingPremium}>
                    <div className={styles.loadingPulse}></div>
                    <span>{intl.formatMessage({ id: 'subs.loading', defaultMessage: 'Loading subtitles...' })}</span>
                </div>
            ) : subtitleLoadStatus === 'transient_error' ? (
                <div className={styles.youtubeLoadingPremium} role="status">
                    <span>{translateKnown(intl, subtitleLoadMessage || 'Temporarily unable to load subtitles.')}</span>
                    {onRetrySubtitles && (
                        <button
                            type="button"
                            onClick={(e) => {
                                e.stopPropagation();
                                onRetrySubtitles();
                            }}
                            className={styles.statusButton}
                        >
                            {intl.formatMessage({ id: 'common.retry', defaultMessage: 'Retry' })}
                        </button>
                    )}
                </div>
            ) : subtitleLoadStatus === 'processing_error' ? (
                <div className={styles.youtubeLoadingPremium} role="status">
                    <span>{translateKnown(intl, subtitleLoadMessage || 'Subtitles could not be processed for this video.')}</span>
                    {onUploadSubtitles && (
                        <button
                            type="button"
                            onClick={(e) => {
                                e.stopPropagation();
                                onUploadSubtitles();
                            }}
                            className={styles.statusButton}
                        >
                            {intl.formatMessage({ id: 'subs.upload', defaultMessage: 'Upload SRT/VTT' })}
                        </button>
                    )}
                    {onRetrySubtitles && (
                        <button
                            type="button"
                            onClick={(e) => {
                                e.stopPropagation();
                                onRetrySubtitles();
                            }}
                            className={styles.statusButton}
                        >
                            {intl.formatMessage({ id: 'common.retry', defaultMessage: 'Retry' })}
                        </button>
                    )}
                </div>
            ) : subtitleLoadStatus === 'no_track' || hasNoSubtitlesForVideo ? (
                <div className={styles.youtubeLoading} role="status">
                    <span>{translateKnown(intl, subtitleLoadMessage || 'No subtitles found for this video.')}</span>
                    {onUploadSubtitles && (
                        <button
                            type="button"
                            onClick={(e) => {
                                e.stopPropagation();
                                onUploadSubtitles();
                            }}
                            className={styles.statusButton}
                        >
                            {intl.formatMessage({ id: 'subs.upload', defaultMessage: 'Upload SRT/VTT' })}
                        </button>
                    )}
                </div>
            ) : currentSubtitle && (
                <>
                    {activeGrammarPoint && (
                        <div key={activeGrammarPoint.tag} className={styles.grammarBadgeContainer}>
                            <button
                                type="button"
                                className={styles.grammarBadge}
                                onClick={(e) => {
                                    e.stopPropagation();
                                    onPauseVideo();
                                    onExploreGrammar(activeGrammarPoint, currentSubtitle || '');
                                }}
                                data-tip={intl.formatMessage({ id: 'grammar.explore', defaultMessage: 'Explore grammar: {name} ({level})' }, { name: activeGrammarPoint.name, level: activeGrammarPoint.cefrLevel })}
                                aria-label={intl.formatMessage({ id: 'grammar.explore', defaultMessage: 'Explore grammar: {name} ({level})' }, { name: activeGrammarPoint.name, level: activeGrammarPoint.cefrLevel })}
                            >
                                <span className={styles.grammarBadgeIconWrapper}>
                                    <Lightbulb size={11} className={styles.grammarBadgeIcon} />
                                </span>
                                <span className={styles.grammarBadgeLabel}>
                                    {activeGrammarPoint.shortLabel || activeGrammarPoint.name}
                                </span>
                                <span className={styles.grammarBadgeCefr}>
                                    {activeGrammarPoint.cefrLevel}
                                </span>
                            </button>
                        </div>
                    )}
                    <p
                        {...touch}
                        key={currentSubtitle}
                        className={`${styles.currentSubtitle} ${blurSubtitles ? styles.isBlurred : ''} ${isTouchRevealed ? styles.isRevealed : ''}`}
                        onContextMenu={(e) => {
                            const isAndroid = /Android/i.test(navigator.userAgent);
                            if (!isAndroid) {
                                e.preventDefault();
                            }
                        }}
                        onMouseEnter={isMobile || bar ? undefined : onPauseVideo}
                        onMouseMove={isMobile || !bar ? undefined : startPeek}
                        onMouseLeave={isMobile || bar ? undefined : handleMouseLeave}
                        onClick={handleSubtitleClick}
                    >
                        {renderedSubtitle}
                    </p>
                </>
            )}
        </>
    );

    if (bar) {
        const isStatus = isLoadingSubtitles || hasNoSubtitlesForVideo || ['loading', 'transient_error', 'processing_error', 'no_track'].includes(subtitleLoadStatus || '');
        const isHidden = blurSubtitles && !isStatus && !isPeeking && !isTouchRevealed && !isPopoverOpen;
        return (
            <PhraseBar
                ref={containerRef}
                face={bar.turned ? 'back' : isHidden ? 'hidden' : 'front'}
                off={!showSubtitles && !isStatus}
                text={blurSubtitles && !isStatus ? bar.text : ''}
                phrase={bar.text}
                size={bar.size}
                back={bar.back}
                backLanguage={bar.backLanguage}
                onPeek={isMobile ? undefined : startPeek}
                onMouseLeave={isMobile ? undefined : endPeek}
                onMouseUp={(e) => {
                    e.stopPropagation();
                    onTextSelection();
                }}
                onTouchStart={() => {
                    if (!isHidden) return;
                    setIsTouchRevealed(true);
                    onPauseVideo();
                }}
                onTouchEnd={(e) => {
                    e.stopPropagation();
                    if (!onTouchSelection) onTextSelection();
                }}
            >
                {content}
            </PhraseBar>
        );
    }

    return (
        <div
            className={`${styles.innerSubtitlesContainer} ${isFullscreen ? styles.fullscreenSubtitles : ''} ${!showSubtitles ? styles.hiddenSubtitles : ''}`}
        >
            <div
                className={`${styles.currentSubtitleContainer} ${isLoadingSubtitles ? styles.loading : ''} ${!currentSubtitle ? styles.isEmpty : styles.hasContent}`}
                ref={containerRef}
                onMouseUp={(e) => {
                    e.stopPropagation();
                    onTextSelection();
                }}
                onTouchStart={handleTouchStart}
                onTouchEnd={handleTouchEnd}
            >
                {content}
            </div>
        </div>
    );
};

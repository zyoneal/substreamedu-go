import React, { useContext, useEffect, useRef, useState, useMemo, useCallback } from 'react';
import YouTube, { YouTubePlayer } from 'react-youtube';
import { translateKnown } from '../../locales/knownMessages';
import { DictionaryService } from '../../services/DictionaryService';
import { GroupService } from '../../services/GroupService';
import { YouTubeService, extractRawYouTubeId } from '../../services/YouTubeService';
import { AuthService } from '../../services/AuthService';
import { VocabularyPreview } from './components/VocabularyPreview';
import { VideoPlayerModals } from './components/VideoPlayerModals';
import { SubtitleSelectionBar } from './components/SubtitleSelectionBar';
import { VideoTranslationPopover } from './components/VideoTranslationPopover';
import { VideoControlsOverlay } from './components/VideoControlsOverlay';
import { SubtitleOverlay } from './components/SubtitleOverlay';
import { WordTooltip } from '../shared/WordTooltip';
import { useSubtitleSearch } from './hooks/useSubtitleSearch';
import { useVideoKeyboardShortcuts } from './hooks/useVideoKeyboardShortcuts';
import { useSubtitleTranslation } from './hooks/useSubtitleTranslation';
import { useVideoDimensions } from './hooks/useVideoDimensions';
import { useVideoPlayer } from './hooks/useVideoPlayer';
import { useWordTooltip } from './hooks/useWordTooltip';
import { useEnglishLexicon } from '../../utils/englishLexicon';
import { useVideoOnboarding } from './hooks/useVideoOnboarding';
import { useVideoModalsState } from './hooks/useVideoModalsState';
import { useVideoSubtitles } from './hooks/useVideoSubtitles';
import {
    formatSubtitleForDisplay,
    renderHighlightedSubtitle,
} from './utils/subtitleHighlightUtils';
import { evaluateSilenceSpeedup } from './utils/subtitlePlaybackModes';
import { getExtendedSubtitleContext } from './utils/subtitleTranslationUtils';
import { phraseSize, roomFrame, savedMoments } from './room/room.logic';
import { usePhraseTurn } from './room/usePhraseTurn';
import { useRoomLight } from './room/useRoomLight';
import styles from './css/VideoPlayerPopover.module.css';
import room from './room/PlayerRoom.module.css';
import { LanguageContext } from '../LanguageContext';
import { AuthContext } from '../../store/AuthContext';
import { useIntl, FormattedMessage } from 'react-intl';
import { ArrowLeft, ArrowRight, AlertTriangle, Languages, Play } from 'lucide-react';
import { Link } from 'react-router-dom';
import { isMobile } from 'react-device-detect';
import MobileHint from '../shared/MobileHint';
import { SelectLanguageModal } from '../shared/SelectLanguageModal';
import { MOBILE_HINT_STEPS } from '../shared/MobileHint.types';
import { SaveWordData, useUserDictionaryItemsLight } from '../../hooks/useDictionary';
import { debugLog, debugError } from '../../utils/debug';
import { DictionaryItem } from './types';

/** The line about the class above the room. */
const GROUP_LINE = 48;

interface VideoPlayerProps {
    videoUrl: string;
    mimeType: string;
    subtitles: { name: string }[];
    onSubtitleSelect?: () => void;
    fetchSubtitles: () => void;
    onSubtitleUpload: (file: File) => Promise<boolean>;
    isExtractingSubtitles?: boolean;
    onSelectAnotherVideo?: () => void;
    isOnboarding?: boolean;
    targetGroupId?: string;
    targetGroupName?: string;
    /** What the page has to say; it gets a place of its own in the room and covers nothing. */
    messages?: React.ReactNode;
}

const VideoPlayer: React.FC<VideoPlayerProps> = ({
    videoUrl,
    subtitles,
    onSubtitleSelect,
    onSubtitleUpload,
    isExtractingSubtitles = false,
    onSelectAnotherVideo,
    isOnboarding = false,
    targetGroupId,
    targetGroupName,
    messages,
}) => {
    const { learningLanguage: contextLearningLanguage, fluentLanguage, setIsPlayerActive } = useContext(LanguageContext);
    const learningLanguage = contextLearningLanguage || 'en';
    const { authorities, isLoggedIn } = useContext(AuthContext);
    const isAdmin = authorities.includes('SYSTEM_ADMIN') || authorities.includes('ADMIN');
    const intl = useIntl();
    const isMountedRef = useRef(true);
    const [isPopoverOpen, setIsPopoverOpen] = useState(false);
    const [isSavingToGroup, setIsSavingToGroup] = useState(false);
    const [notification, setNotification] = useState<string | null>(null);
    const [dictionaryItems, setDictionaryItems] = useState<DictionaryItem[]>([]);
    const [highlightedWords, setHighlightedWords] = useState<DictionaryItem[]>([]);
    const [showMobileHint, setShowMobileHint] = useState(true);
    const [skipSilence, setSkipSilence] = useState(false);
    const lastAppliedPlaybackRateRef = useRef<number>(1);
    const lastFetchedResourceRef = useRef<string | null>(null);

    useEffect(() => {
        isMountedRef.current = true;
        setIsPlayerActive?.(true);
        return () => {
            setIsPlayerActive?.(false);
            isMountedRef.current = false;
        };
    }, [setIsPlayerActive]);

    const { data: userDictionaryItems, isError: dictionaryError } = useUserDictionaryItemsLight();

    const showNotification = useCallback((message: string) => {
        setNotification(message);
        setTimeout(() => setNotification(null), 3000);
    }, []);

    // 1. Core video playback hook
    const videoPlayer = useVideoPlayer({
        videoUrl,
        isPopoverOpen,
    });

    const {
        videoRef,
        videoContainerRef,
        videoWrapperRef,
        youtubePlayerRef,
        videoId,
        isPlaying,
        volume,
        isMuted,
        progress,
        duration,
        currentTime,
        isFullscreen,
        showControls,
        playbackError,
        safePlay,
        togglePlayPause,
        pauseVideo,
        playVideo,
        seekTo,
        handleSeek,
        handleVolumeChange,
        toggleMute,
        toggleFullscreen,
        formatTime,
        handlePlayerReady,
        handleVideoMetadata,
        handleVideoError,
        handleVideoClick,
        setCurrentTime,
        setProgress,
        setIsPlaying,
        setShowControls,
    } = videoPlayer;

    // 2. Onboarding state hook
    const {
        setOnboardingStep,
        isGuestDemoMode,
        isOnboardingActive,
        isOnboardingMode,
        handleDismissOnboarding,
        onboardingUnderlineWords,
    } = useVideoOnboarding({
        videoUrl,
        videoId,
        isLoggedIn,
        isPopoverOpen,
        isOnboardingProp: isOnboarding,
    });

    // 3. Dictionary items loading for cards
    const fetchDictionaryItemsForCards = useCallback(async (resourceId?: string, force: boolean = false) => {
        if (!AuthService.getUserEmail()) {
            setDictionaryItems([]);
            return;
        }
        let name = resourceId || (videoId ? `yt:${videoId}` : '');
        if (videoId && name && !name.startsWith('yt:') && name === videoId) {
            name = `yt:${name}`;
        }
        if (!name) {
            debugLog('No fileName available for cards dictionary fetch');
            return;
        }
        if (!force && lastFetchedResourceRef.current === name) {
            debugLog('Skipping duplicate cards dictionary fetch for:', name);
            return;
        }
        lastFetchedResourceRef.current = name;
        try {
            const items = await DictionaryService.fetchDictionaryItemsByResourceName(name);
            setDictionaryItems(items);
            debugLog('Cards dictionary items loaded successfully:', items.length);
        } catch (err) {
            debugError('Failed to fetch cards dictionary items:', err);
            setDictionaryItems([]);
        }
    }, [videoId]);

    // 4. Subtitles synchronization and lifecycle hook
    const {
        subtitlesForVideo,
        setSubtitlesForVideo,
        currentSubtitle,
        currentCueStartMs,
        selectedSubtitle,
        setSelectedSubtitle,
        fileName,
        setFileName,
        videoFileName,
        handleDelayChange,
        showSubtitles,
        setShowSubtitles,
        setBlurSubtitles,
        effectiveBlur,
        effectiveDelay,
        isUploading,
        isYoutubeSubsLoading,
        youtubeSubsStatus,
        youtubeSubsMessage,
        retryYoutubeSubtitles,
        sanitizeSubtitles,
        getResourceName,
        handleSubtitleClick,
        subtitleInputRef,
        handleSubtitleUploadEvent,
    } = useVideoSubtitles({
        videoUrl,
        videoId,
        videoRef,
        youtubePlayerRef,
        duration,
        setCurrentTime,
        setProgress,
        onSubtitleSelect,
        onSubtitleUpload: isLoggedIn ? onSubtitleUpload : undefined,
        showNotification,
        fetchDictionaryItemsForCards,
    });

    // 5. Video Modals state hook
    const {
        isReelModalOpen,
        setIsReelModalOpen,
        reelModalData,
        selectedGrammarPoint,
        setSelectedGrammarPoint,
        selectedGrammarSentence,
        setSelectedGrammarSentence,
        isGrammarModalOpen,
        setIsGrammarModalOpen,
        isGrammarIndexOpen,
        setIsGrammarIndexOpen,
        isLessonStudioOpen,
        setIsLessonStudioOpen,
        showLanguageOverlay,
        setShowLanguageOverlay,
        activeGrammarPoint,
        videoGrammarMatches,
        openReelModal,
    } = useVideoModalsState({
        currentSubtitle,
        subtitlesForVideo,
    });

    // 6. Word Tooltip DOM hover hook
    const { tooltipState } = useWordTooltip();
    const lexiconReady = useEnglishLexicon();

    // 7. Video Dimensions hook
    const [viewport, setViewport] = useState(() => ({ width: window.innerWidth, height: window.innerHeight }));
    useEffect(() => {
        const resize = () => setViewport({ width: window.innerWidth, height: window.innerHeight });
        window.addEventListener('resize', resize);
        return () => window.removeEventListener('resize', resize);
    }, []);
    const frame = roomFrame(viewport.width, viewport.height, targetGroupId ? GROUP_LINE : 0);
    const { playerWidth, mediaAspectRatio, toggleMaxFit, handleVideoMetadataWithAspect } = useVideoDimensions({
        videoUrl,
        videoId,
        videoRef,
        handleVideoMetadata,
        verticalOverhead: frame.vertical,
        horizontalPadding: frame.horizontal,
    });

    // 8. Subtitle Search hook
    const {
        isSearchingSubtitles,
        showSubtitleSearchModal,
        setShowSubtitleSearchModal,
        showFilmSelection,
        setShowFilmSelection,
        openTitleSearch,
        availableSubtitles,
        availableFilms,
        searchQueryForFilms,
        isTemporarySubtitles,
        temporarySubtitleInfo,
        searchSubtitlesForVideo,
        handleSelectFilmForSubtitles,
        handleQuickTest,
        handleKeepTemporarySubtitles,
        handleDiscardTemporarySubtitles,
        handleSelectSubtitleFromSearch,
    } = useSubtitleSearch({
        videoId,
        videoUrl,
        learningLanguage,
        videoRef,
        duration,
        subtitlesForVideo,
        setSubtitlesForVideo,
        setFileName,
        setSelectedSubtitle,
        sanitizeSubtitles,
        onSubtitleUpload,
        showNotification,
    });

    const groupSaveWordMutation = useMemo(() => {
        if (!targetGroupId) return undefined;
        const label = targetGroupName || intl.formatMessage({ id: 'video.group', defaultMessage: 'Group' });
        return {
            isPending: isSavingToGroup,
            mutate: async (data: SaveWordData) => {
                setIsSavingToGroup(true);
                try {
                    const playerTitle =
                        typeof (youtubePlayerRef.current as any)?.getVideoData === 'function'
                            ? ((youtubePlayerRef.current as any).getVideoData()?.title || '').trim()
                            : '';
                    const candidateTitle =
                        playerTitle ||
                        (videoFileName && !extractRawYouTubeId(videoFileName) ? videoFileName.trim() : '') ||
                        (data.resourceName || '').trim();
                    const resolvedTitle = candidateTitle
                        ? await YouTubeService.resolveTitleIfYouTubeId(candidateTitle)
                        : '';
                    const cleanTitle = resolvedTitle.replace(/^yt:/, '').trim() || 'Video Lesson Words';
                    const result = await GroupService.addWordToGroup(targetGroupId, {
                        wordSetTitle: cleanTitle,
                        text: data.highlightedText,
                        translation: data.translation ?? undefined,
                        context: data.context ?? undefined,
                        definition: data.definition ?? undefined,
                    });
                    const localItem: DictionaryItem = {
                        id: Date.now(),
                        resourceName: cleanTitle,
                        highlightedText: result.item.text,
                        translatedText: result.item.translation,
                        context: result.item.context,
                        definition: result.item.definition,
                    };
                    setDictionaryItems((prev) =>
                        prev.some((it) => it.highlightedText?.toLowerCase() === localItem.highlightedText?.toLowerCase())
                            ? prev
                            : [...prev, localItem]
                    );
                    setHighlightedWords((prev) =>
                        prev.some((it) => it.highlightedText?.toLowerCase() === localItem.highlightedText?.toLowerCase())
                            ? prev
                            : [...prev, localItem]
                    );
                    setIsPopoverOpen(false);
                    showNotification(
                        result.alreadyExists
                            ? intl.formatMessage({ id: 'video.groupExists', defaultMessage: '"{word}" is already saved in {group}' }, { word: data.highlightedText, group: label })
                            : intl.formatMessage({ id: 'video.groupSaved', defaultMessage: 'Saved "{word}" to {group}' }, { word: data.highlightedText, group: label })
                    );
                } catch {
                    showNotification(intl.formatMessage({ id: 'video.groupSaveFailed', defaultMessage: 'Failed to save word to {group}. Please try again.' }, { group: label }));
                } finally {
                    setIsSavingToGroup(false);
                }
            },
        };
    }, [targetGroupId, targetGroupName, isSavingToGroup, showNotification, intl, videoFileName, youtubePlayerRef]);

    // 9. Subtitle Translation & Dictionary hook
    const {
        translationData,
        setTranslationData,
        selectedText,
        setSelectedText,
        selectedSentence,
        isLoading,
        showSubmitButton,
        selectionPosition,
        translationOptions,
        handleSelectOption,
        handleTextSelection,
        processSelection,
        fetchTranslation,
        resetPopoverState,
        saveToDict,
        isSaving,
    } = useSubtitleTranslation({
        disableLemmatization: true,
        videoUrl,
        currentCueStartMs,
        currentSubtitle,
        subtitlesForVideo,
        fluentLanguage,
        learningLanguage,
        getResourceName,
        isMobile,
        pauseVideo,
        playVideo,
        showNotification,
        isMountedRef,
        dictionaryItems,
        setDictionaryItems,
        setHighlightedWords,
        setOnboardingStep,
        onRequireLanguageSelection: () => setShowLanguageOverlay(true),
        customSaveWordMutation: groupSaveWordMutation,
        isPopoverOpen,
        setIsPopoverOpen,
    });

    // 10. Video Keyboard Shortcuts hook
    const { handleRepeatCurrentSubtitle } = useVideoKeyboardShortcuts({
        videoId,
        youtubePlayerRef,
        videoRef,
        playVideo,
        pauseVideo,
        safePlay,
        resetPopoverState,
        toggleMaxFit,
        subtitlesForVideo,
        currentSubtitle,
    });

    // 2x Silence Speed-Up during long gaps without subtitles.
    // Always uses raw media playback time (without subtitle display delay) so speech audio is never sped up when -2s delay is active.
    useEffect(() => {
        const currentTimeMs = currentTime * 1000;
        const targetRate = evaluateSilenceSpeedup({
            currentTimeMs,
            isPlaying,
            skipSilence,
            subtitles: Array.isArray(subtitlesForVideo) ? subtitlesForVideo : [],
        });
        if (targetRate !== lastAppliedPlaybackRateRef.current) {
            lastAppliedPlaybackRateRef.current = targetRate;
            if (videoId && youtubePlayerRef.current && typeof (youtubePlayerRef.current as any).setPlaybackRate === 'function') {
                (youtubePlayerRef.current as any).setPlaybackRate(targetRate);
            } else if (videoRef.current) {
                videoRef.current.playbackRate = targetRate;
            }
        }
    }, [currentTime, isPlaying, skipSilence, subtitlesForVideo, videoId, youtubePlayerRef, videoRef]);

    // Subtitle card loading on filename/videoId change
    useEffect(() => {
        if (fileName || videoId) {
            fetchDictionaryItemsForCards(videoId ? `yt:${videoId}` : fileName);
        }
    }, [fileName, videoId, fetchDictionaryItemsForCards]);

    // Cached dictionary items sync
    useEffect(() => {
        if (userDictionaryItems) {
            const actualItems = Array.isArray(userDictionaryItems)
                ? userDictionaryItems
                : ((userDictionaryItems as any).items || []);
            const normalizedItems = actualItems.map((item: any) => ({
                id: item.id,
                resourceName: item.resourceName || '',
                highlightedText: item.highlightedText || '',
                translatedText: item.translatedText,
                context: item.context || '',
                definition: item.definition,
                status: item.status,
                repetitionLevel: item.repetitionLevel,
            }));
            setHighlightedWords(normalizedItems);
        }
    }, [userDictionaryItems]);

    // Context menu prevention on video container
    useEffect(() => {
        const preventContextMenu = (e: Event) => {
            if (videoWrapperRef.current?.contains(e.target as Node)) {
                e.preventDefault();
                return false;
            }
        };

        document.addEventListener('contextmenu', preventContextMenu);
        return () => {
            document.removeEventListener('contextmenu', preventContextMenu);
        };
    }, [videoWrapperRef]);

    // Touch seek handler
    const handleTouchSeek = useCallback((e: React.TouchEvent<HTMLDivElement>) => {
        const touch = (e.touches && e.touches.length > 0) ? e.touches[0] : (e.changedTouches && e.changedTouches.length > 0) ? e.changedTouches[0] : null;
        if (!touch || !duration) return;
        if (e.cancelable) e.preventDefault();
        const seekBar = e.currentTarget;
        const rect = seekBar.getBoundingClientRect();
        const pos = Math.max(0, Math.min(1, (touch.clientX - rect.left) / rect.width));
        seekTo(pos * duration);
    }, [seekTo, duration]);

    // Auto-hide controls after 3.5s of playback
    useEffect(() => {
        if (!showControls || !isPlaying) return;
        const timer = setTimeout(() => {
            setShowControls(false);
        }, 3500);
        return () => clearTimeout(timer);
    }, [showControls, isPlaying, setShowControls]);

    const handleYoutubePlay = useCallback(() => {
        setIsPlaying(true);
        if (youtubePlayerRef.current?.unloadModule) {
            try { youtubePlayerRef.current.unloadModule('captions'); } catch { }
        }
    }, [setIsPlaying, youtubePlayerRef]);

    const handleYoutubeStateChange = useCallback((event: { target: YouTubePlayer }) => {
        if (event.target?.unloadModule) {
            try { event.target.unloadModule('captions'); } catch { }
        }
    }, []);

    const lessonSubtitles = useMemo(() =>
        isLessonStudioOpen && Array.isArray(subtitlesForVideo) ? subtitlesForVideo.map(s => ({
            start: s.startTimeMs / 1000,
            end: s.endTimeMs / 1000,
            text: s.text,
        })) : [], [isLessonStudioOpen, subtitlesForVideo]);

    const youtubeOpts = useMemo(() => ({
        width: '100%',
        height: '100%',
        playerVars: {
            hl: intl.locale,
            autoplay: 1,
            controls: 0,
            rel: 0,
            modestbranding: 1,
            playsinline: 1,
            iv_load_policy: 3,
            quality: 'hd1080',
            cc_load_policy: 3,
            cc_lang_pref: 'invalid',
        },
    }), [intl.locale]);

    const compactPlayer = isMobile || viewport.width <= 768 || frame.landscape;
    const [studyBar, setStudyBar] = useState<HTMLDivElement | null>(null);
    const [deck, setDeck] = useState<HTMLDivElement | null>(null);
    const renderedSubtitleNode = useMemo(
        () =>
            renderHighlightedSubtitle(
                formatSubtitleForDisplay(currentSubtitle || ''),
                highlightedWords,
                undefined,
                onboardingUnderlineWords
            ),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [currentSubtitle, highlightedWords, onboardingUnderlineWords, lexiconReady]
    );

    const phrase = formatSubtitleForDisplay(currentSubtitle || '');
    const { turned, busy: isTurning, back, turn } = usePhraseTurn({
        phrase: showSubtitles ? phrase.replace(/\s+/g, ' ') : '',
        resourceName: getResourceName,
        extendedContext: () => getExtendedSubtitleContext(subtitlesForVideo, currentSubtitle, currentCueStartMs) || undefined,
        learningLanguage,
        fluentLanguage,
        onAsk: pauseVideo,
        onNoLanguage: () => setShowLanguageOverlay(true),
        onFail: showNotification,
    });

    // A look at the phrase only stops the video for a moment: it goes on by itself, and the room stays dark.
    const [isPeeking, setIsPeeking] = useState(false);
    const startPeek = () => {
        if (isPlaying) setIsPeeking(true);
        pauseVideo();
    };
    const endPeek = () => {
        if (!isPeeking || turned) return;
        setIsPeeking(false);
        playVideo();
    };
    useEffect(() => { if (isPlaying) setIsPeeking(false); }, [isPlaying]);

    const [youtubeTitle, setYoutubeTitle] = useState<{ id: string; title: string }>();
    const title = videoId ? (youtubeTitle?.id === videoId ? youtubeTitle.title : '') : videoFileName;
    const roomColor = videoId ? 'video' : 'film';
    const { isLit, isIdle, wake } = useRoomLight(roomColor, !isPlaying && (!isPeeking || isPopoverOpen || turned), isPlaying);
    const marks = useMemo(() => savedMoments(subtitlesForVideo, dictionaryItems, duration), [subtitlesForVideo, dictionaryItems, duration]);
    // A narrow video keeps a readable phrase under it.
    const available = Math.max(1, viewport.width - frame.horizontal);
    const screenWidth = Math.min(playerWidth, available,
        Math.floor(Math.max(144, viewport.height - frame.vertical) * mediaAspectRatio));
    const deckWidth = frame.landscape ? viewport.width - screenWidth - 58 : Math.min(available, Math.max(screenWidth, frame.wide ? 640 : 744));
    const phraseWidth = frame.landscape || viewport.width <= 768 ? deckWidth - 32 : deckWidth - 2 * (frame.bar + 10) - 48;
    const bar = {
        text: phrase,
        size: phraseSize(phrase, phraseWidth, frame.bar - 14),
        back,
        backLanguage: fluentLanguage || undefined,
        turned,
    };
    const hasPhrases = Boolean(selectedSubtitle || videoId);
    const turnLabel = turned
        ? intl.formatMessage({ id: 'room.turnBack', defaultMessage: 'Turn the phrase back to English' })
        : intl.formatMessage({ id: 'room.turn', defaultMessage: 'Turn the phrase to its translation' });
    const subtitleLine = (
        <SubtitleOverlay
            isFullscreen={isFullscreen}
            showSubtitles={showSubtitles}
            currentSubtitle={currentSubtitle}
            isLoadingSubtitles={isYoutubeSubsLoading || isSearchingSubtitles || (Boolean(videoId) && isUploading)}
            hasNoSubtitlesForVideo={Boolean(videoId && (!subtitlesForVideo || subtitlesForVideo.length === 0))}
            subtitleLoadStatus={videoId ? youtubeSubsStatus : undefined}
            subtitleLoadMessage={videoId ? youtubeSubsMessage : undefined}
            onRetrySubtitles={videoId ? retryYoutubeSubtitles : undefined}
            onUploadSubtitles={() => subtitleInputRef.current?.click()}
            activeGrammarPoint={activeGrammarPoint}
            blurSubtitles={effectiveBlur}
            isMobile={isMobile}
            isPopoverOpen={isPopoverOpen}
            isLoadingTranslation={isLoading}
            containerRef={videoWrapperRef}
            onTextSelection={handleTextSelection}
            onTouchSelection={processSelection}
            onExploreGrammar={(point, sentence) => {
                pauseVideo();
                setSelectedGrammarPoint(point);
                setSelectedGrammarSentence(sentence);
                setIsGrammarModalOpen(true);
            }}
            onPauseVideo={isFullscreen ? pauseVideo : startPeek}
            onPlayVideo={isFullscreen ? playVideo : endPeek}
            bar={isFullscreen ? undefined : bar}
            renderedSubtitle={renderedSubtitleNode}
            showOnboardingPointer={false}
            isOnboardingMode={isOnboardingMode}
            hasSelectedText={isPopoverOpen}
        />
    );

    const hasMessages = Boolean(messages || notification);
    const allMessages = (
        <>
            {messages}
            {notification && <div className={room.notification} role="status">{translateKnown(intl, notification)}</div>}
        </>
    );
    const isChecking = Boolean(isTemporarySubtitles && temporarySubtitleInfo);

    return (
        <div
            className={isFullscreen ? styles.container : room.room}
            data-room={roomColor}
            data-lit={isLit}
            data-idle={isIdle}
            data-wide={frame.wide}
            data-landscape={frame.landscape}
            onPointerDown={wake}
            onPointerMove={wake}
            style={{
                '--screen-w': `${screenWidth}px`, '--screen-h': `${screenWidth / mediaAspectRatio}px`,
                '--deck-w': `${deckWidth}px`, '--b': `${frame.bar}px`,
            } as React.CSSProperties}
        >
            {/* Opened from the message that the video has no subtitles; a file has its own choice in SubtitleSelectionBar. */}
            {videoId && (
                <input
                    ref={subtitleInputRef}
                    type="file"
                    accept=".srt,.vtt"
                    onChange={handleSubtitleUploadEvent}
                    hidden
                />
            )}

            <div className={isFullscreen ? styles.expandedVideo : room.view}>
                <div
                    className={isFullscreen ? `${styles.videoWrapper} ${styles.expandedPlayer}` : room.wrapper}
                    ref={videoContainerRef}
                    data-messages={hasMessages && !isChecking}
                    style={isFullscreen ? {
                        width: '100%',
                        height: '100%',
                        maxWidth: '100%',
                        margin: 0,
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'center',
                        backgroundColor: 'var(--color-canvas)',
                    } : undefined}
                >
                    {!isFullscreen && isTemporarySubtitles && temporarySubtitleInfo && (
                        <div className={room.check} role="status" data-messages={hasMessages}>
                            <div>
                                <p>
                                    {intl.formatMessage({ id: 'video.testing', defaultMessage: 'Testing: {name}' }, { name: temporarySubtitleInfo.releaseName || temporarySubtitleInfo.name })}
                                </p>
                                {hasMessages ? allMessages : <p>
                                    {intl.formatMessage({ id: 'video.testingHint', defaultMessage: 'Watch video to check sync. Keep if good or discard to try another.' })}
                                </p>}
                            </div>
                            <div className={room.checkActions}>
                                <button
                                    onClick={handleKeepTemporarySubtitles}
                                    aria-label={intl.formatMessage({ id: 'video.keepLabel', defaultMessage: 'Keep temporary subtitles' })}
                                    className={room.boxButton}
                                >
                                    {intl.formatMessage({ id: 'video.keep', defaultMessage: 'Keep' })}
                                </button>
                                <button
                                    onClick={handleDiscardTemporarySubtitles}
                                    aria-label={intl.formatMessage({ id: 'video.discardLabel', defaultMessage: 'Discard and try another subtitle' })}
                                    className={room.textButton}
                                >
                                    {intl.formatMessage({ id: 'video.tryAnother', defaultMessage: 'Try Another' })}
                                </button>
                            </div>
                        </div>
                    )}

                    {!isFullscreen && hasMessages && !isChecking && <div className={room.messages}>{allMessages}</div>}

                    {!isFullscreen && (
                        isGuestDemoMode ? (
                            <div className={room.top} data-testid="demo-player-header">
                                <Link
                                    to="/"
                                    onClick={handleDismissOnboarding}
                                    className={room.textButton}
                                    aria-label={intl.formatMessage({ id: 'videoPage.backToHome', defaultMessage: 'Back to Home' })}
                                >
                                    <ArrowLeft size={16} />
                                    <span>
                                        <FormattedMessage id="videoPage.backToHome" defaultMessage="Back to Home" />
                                    </span>
                                </Link>

                                <Link to="/login" className={room.boxButton}>
                                    <span>
                                        <FormattedMessage id="videoPage.startFreeCta" defaultMessage="Start Free" />
                                    </span>
                                    <ArrowRight size={13} />
                                </Link>
                            </div>
                        ) : (
                            <div className={room.top}>
                                {isOnboardingActive ? (
                                    <Link
                                        to={isLoggedIn ? '/dashboard' : '/'}
                                        onClick={handleDismissOnboarding}
                                        className={room.textButton}
                                        aria-label={intl.formatMessage({ id: 'exit', defaultMessage: 'Exit' })}
                                    >
                                        <ArrowLeft size={18} />
                                        <span>
                                            <FormattedMessage id="exit" defaultMessage="Exit" />
                                        </span>
                                    </Link>
                                ) : (
                                    onSelectAnotherVideo && (
                                        <button
                                            onClick={onSelectAnotherVideo}
                                            className={room.textButton}
                                            aria-label={intl.formatMessage({ id: 'videoPage.selectAnotherVideo', defaultMessage: 'Replace' })}
                                        >
                                            <ArrowLeft size={18} />
                                            <span>
                                                <FormattedMessage id="videoPage.selectAnotherVideo" defaultMessage="Replace" />
                                            </span>
                                        </button>
                                    )
                                )}
                                {title && !isOnboardingActive && <span className={room.title} title={title} dir="auto">{title}</span>}
                                {isLoggedIn && /^en(?:[-_]|$)/i.test(learningLanguage) && (
                                    <VocabularyPreview cues={subtitlesForVideo} items={userDictionaryItems}
                                        error={dictionaryError} onPause={pauseVideo}
                                        onPlay={time => {
                                            seekTo(Math.max(0, time - effectiveDelay));
                                            playVideo();
                                        }} />
                                )}
                            </div>
                        )
                    )}

                    <div
                        data-surface="espresso"
                        className={isFullscreen ? `${styles.videoWithSubtitles} ${styles.fullscreenContainer}` : room.scene}
                        style={isFullscreen ? {
                            position: 'relative',
                            width: '100%',
                            height: '100%',
                            display: 'block',
                        } : undefined}
                    >
                        <div
                            className={isFullscreen ? styles.videoPlayerContainer : room.screen}
                            onPointerDown={event => {
                                if (event.pointerType === 'touch') setShowControls(true);
                            }}
                            onClick={handleVideoClick}
                            onMouseMove={() => {
                                if (!showControls) setShowControls(true);
                            }}
                            style={isFullscreen ? {
                                position: 'absolute',
                                top: 0,
                                left: 0,
                                right: 0,
                                bottom: 0,
                                width: '100%',
                                height: '100%',
                                display: 'flex',
                                justifyContent: 'center',
                                alignItems: 'center',
                            } : undefined}
                        >
                            {videoId ? (
                                <div className={isFullscreen ? styles.youtubePlayerWrapper : room.youtube}>
                                    <YouTube
                                        videoId={videoId}
                                        onReady={event => {
                                            handlePlayerReady(event);
                                            const name = event.target.getVideoData?.()?.title;
                                            if (name) setYoutubeTitle({ id: videoId, title: name });
                                        }}
                                        onPlay={handleYoutubePlay}
                                        onPause={() => setIsPlaying(false)}
                                        onEnd={() => setIsPlaying(false)}
                                        onStateChange={handleYoutubeStateChange}
                                        className={styles.videoPlayer}
                                        opts={youtubeOpts}
                                    />
                                </div>
                            ) : (
                                <video
                                    ref={videoRef}
                                    src={videoUrl}
                                    className={`${styles.videoPlayer} ${isFullscreen ? styles.fullscreenVideoMode : ''}`}
                                    playsInline
                                    autoPlay
                                    onLoadedMetadata={handleVideoMetadataWithAspect}
                                    onCanPlay={handleVideoMetadataWithAspect}
                                    onError={handleVideoError}
                                    onPlay={() => setIsPlaying(true)}
                                    onPause={() => setIsPlaying(false)}
                                    {...({ 'webkit-playsinline': 'true' } as any)}
                                    {...({ 'x-webkit-airplay': 'allow' } as any)}
                                    style={isFullscreen ? {
                                        width: '100%',
                                        height: '100%',
                                        maxWidth: '100%',
                                        maxHeight: '100%',
                                        objectFit: 'contain',
                                    } : undefined}
                                >
                                    {intl.formatMessage({ id: 'video.noVideoTag', defaultMessage: 'Your browser does not support the video tag.' })}
                                </video>
                            )}

                            {playbackError && (
                                <div className={styles.playbackErrorOverlay}>
                                    <div className={styles.playbackErrorContent}>
                                        <div className={styles.playbackErrorIcon}>
                                            <AlertTriangle size={36} className="text-red-400 mx-auto" />
                                        </div>
                                        <h3>
                                            {playbackError === 'codec_unsupported'
                                                ? intl.formatMessage({ id: 'video.codecTitle', defaultMessage: 'Video Codec Unsupported' })
                                                : (sessionStorage.getItem('videoSource') === 'googledrive' || (videoUrl && videoUrl.includes('drive.google.com')))
                                                    ? intl.formatMessage({ id: 'video.driveErrorTitle', defaultMessage: 'Google Drive Video Playback Error' })
                                                    : intl.formatMessage({ id: 'video.errorTitle', defaultMessage: 'Playback Error' })}
                                        </h3>
                                        <p>
                                            {playbackError === 'codec_unsupported'
                                                ? intl.formatMessage({ id: 'video.codecText', defaultMessage: 'Your device (likely Chromebook) cannot decode this specific MP4/MKV video track. Only audio is playing.' })
                                                : (sessionStorage.getItem('videoSource') === 'googledrive' || (videoUrl && videoUrl.includes('drive.google.com')))
                                                    ? intl.formatMessage({ id: 'video.driveErrorText', defaultMessage: 'The video could not be streamed from Google Drive. Ensure the file sharing is set to "Anyone with the link can view", the file is an MP4/WebM video, and daily download limits are not exceeded.' })
                                                    : intl.formatMessage({ id: 'video.errorText', defaultMessage: 'Could not play this video. Try reloading the page or using an MP4 (H.264) file.' })}
                                        </p>
                                        <div className={styles.playbackErrorAdvice}>
                                            <strong>{intl.formatMessage({ id: 'video.tip', defaultMessage: 'Tip:' })}</strong>{' '}
                                            {(sessionStorage.getItem('videoSource') === 'googledrive' || (videoUrl && videoUrl.includes('drive.google.com')))
                                                ? intl.formatMessage({ id: 'video.driveTip', defaultMessage: 'Check Google Drive sharing settings (Right click file → Share → "Anyone with the link").' })
                                                : intl.formatMessage({ id: 'video.convertTip', defaultMessage: 'Try converting the file to MP4 (H.264) or WebM for better compatibility.' })}
                                        </div>
                                        <button className={styles.minimalistButton} onClick={() => window.location.reload()}>
                                            {intl.formatMessage({ id: 'video.reload', defaultMessage: 'Reload Page' })}
                                        </button>
                                    </div>
                                </div>
                            )}

                            {isFullscreen && !isPlaying && (
                                <button
                                    type="button"
                                    className={styles.centerBigPlayButton}
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        playVideo();
                                    }}
                                    aria-label={intl.formatMessage({ id: 'video.playVideo', defaultMessage: 'Play video' })}
                                    data-testid="center-big-play-button"
                                >
                                    <Play size={40} fill="currentColor" />
                                </button>
                            )}

                            <VideoControlsOverlay
                                studyBar={studyBar}
                                deck={deck}
                                marks={marks}
                                hasTrack={!!subtitlesForVideo?.length}
                                showControls={showControls || !isPlaying}
                                isPlaying={isPlaying}
                                currentTime={currentTime}
                                duration={duration}
                                progress={progress}
                                volume={volume}
                                isMuted={isMuted}
                                isFullscreen={isFullscreen}
                                isMobile={compactPlayer}
                                showSubtitles={showSubtitles}
                                blurSubtitles={effectiveBlur}
                                delay={effectiveDelay}
                                skipSilence={skipSilence}
                                formatTime={formatTime}
                                onVideoClick={handleVideoClick}
                                onTogglePlayPause={togglePlayPause}
                                onOpenGrammarIndex={() => {
                                    pauseVideo();
                                    setIsGrammarIndexOpen(true);
                                }}
                                onOpenLessonStudio={() => {
                                    pauseVideo();
                                    setIsLessonStudioOpen(true);
                                }}
                                onToggleSubtitles={() => setShowSubtitles(!showSubtitles)}
                                onToggleBlur={() => setBlurSubtitles(prev => !prev)}
                                onDelayChange={handleDelayChange}
                                onRepeatCurrentSubtitle={handleRepeatCurrentSubtitle}
                                onToggleSkipSilence={() => setSkipSilence(prev => !prev)}
                                onToggleMute={toggleMute}
                                onVolumeChange={handleVolumeChange}
                                onSeek={handleSeek}
                                onTouchSeek={handleTouchSeek}
                                onSeekTo={seekTo}
                                onToggleFullscreen={toggleFullscreen}
                            />
                        </div>

                        {isFullscreen ? hasPhrases && subtitleLine : (
                            <>
                                <span className={room.lid} aria-hidden="true" />
                                <span className={room.edge} aria-hidden="true" />
                                <div ref={setDeck} className={room.deck}>
                                    {hasPhrases ? subtitleLine : isExtractingSubtitles ? (
                                        <div className={room.panel} role="status">
                                            {intl.formatMessage({ id: 'video.extracting', defaultMessage: 'Extracting internal subtitles...' })}
                                        </div>
                                    ) : (
                                        <SubtitleSelectionBar
                                            subtitles={subtitles}
                                            fileName={fileName || ''}
                                            isSearchingSubtitles={isSearchingSubtitles}
                                            isUploading={isUploading}
                                            subtitleInputRef={subtitleInputRef}
                                            onSelectSubtitle={handleSubtitleClick}
                                            onSearchSubtitles={() => searchSubtitlesForVideo()}
                                            onUploadSubtitles={handleSubtitleUploadEvent}
                                        />
                                    )}
                                    {hasPhrases && (
                                        <button
                                            type="button"
                                            className={room.turn}
                                            onClick={turn}
                                            disabled={!turned && (!phrase || !showSubtitles || isTurning)}
                                            aria-pressed={turned}
                                            aria-busy={isTurning}
                                            aria-label={turnLabel}
                                            data-tip={turnLabel}
                                        >
                                            <Languages strokeWidth={1.75} aria-hidden="true" />
                                            <span>{turned ? intl.formatMessage({ id: 'room.original', defaultMessage: 'Original' })
                                                : intl.formatMessage({ id: 'room.translation', defaultMessage: 'Translation' })}</span>
                                        </button>
                                    )}
                                </div>
                                <div ref={setStudyBar} className={room.tools} />
                            </>
                        )}
                    </div>
                </div>
                {isFullscreen && notification && <div className={styles.notification} role="status">{translateKnown(intl, notification)}</div>}
            </div>

            <VideoTranslationPopover
                selectionPosition={selectionPosition}
                isPopoverOpen={isPopoverOpen}
                isLoading={isLoading}
                isMobile={isMobile}
                isOnboarding={isOnboardingMode}
                selectedText={selectedText}
                selectedSentence={selectedSentence}
                translationData={translationData}
                translationOptions={translationOptions}
                isSaving={isSaving}
                isAdmin={isAdmin}
                showSubmitButton={showSubmitButton}
                showSubscribeButton={false}
                onSelectOption={handleSelectOption}
                onChunkClick={(chunk) => {
                    if (selectedSentence) {
                        setSelectedText(chunk);
                        fetchTranslation(chunk, selectedSentence, false);
                    }
                }}
                onSaveToDict={saveToDict}
                onOpenReelModal={() => {
                    if (!selectedText) return;
                    const exactSub = subtitlesForVideo?.find(s => s.text === selectedSentence);
                    const timeSub = subtitlesForVideo?.find(s => currentTime >= s.startTimeMs / 1000 - 0.5 && currentTime <= s.endTimeMs / 1000 + 0.5);
                    const curSub = exactSub || timeSub;

                    const startSec = curSub ? curSub.startTimeMs / 1000 : Math.max(0, currentTime - 2);
                    const endSec = curSub ? curSub.endTimeMs / 1000 : currentTime + 3;
                    const sentence = curSub ? curSub.text : selectedSentence || selectedText;

                    openReelModal({
                        word: selectedText,
                        translation: translationData.translation || '',
                        transcription: translationData.transcription || undefined,
                        sentence,
                        startSec,
                        endSec,
                    });
                    setIsPopoverOpen(false);
                }}
                onClose={() => {
                    setIsPopoverOpen(false);
                    resetPopoverState();
                }}
                onMouseEnter={pauseVideo}
                onRemoveImage={() => {
                    setTranslationData(prev => ({ ...prev, showImage: false }));
                }}
            />

            <SelectLanguageModal isOpen={showLanguageOverlay} onClose={() => setShowLanguageOverlay(false)} />

            <MobileHint
                isVisible={isMobile && showMobileHint}
                onClose={() => setShowMobileHint(false)}
                steps={MOBILE_HINT_STEPS.VIDEO_PLAYER}
            />

            <WordTooltip tooltip={tooltipState} />

            <VideoPlayerModals
                showSubtitleSearchModal={showSubtitleSearchModal}
                availableSubtitles={availableSubtitles}
                isSearchingSubtitles={isSearchingSubtitles}
                onCloseSubtitleSearch={() => setShowSubtitleSearchModal(false)}
                onSelectSubtitleFromSearch={handleSelectSubtitleFromSearch}
                onQuickTest={handleQuickTest}
                onSearchDifferentTitle={openTitleSearch}
                showFilmSelection={showFilmSelection}
                availableFilms={availableFilms}
                searchQueryForFilms={searchQueryForFilms}
                onCloseFilmSelection={() => setShowFilmSelection(false)}
                onSelectFilm={handleSelectFilmForSubtitles}
                onSearchAgain={searchSubtitlesForVideo}
                isReelModalOpen={isReelModalOpen}
                reelModalData={reelModalData}
                videoSource={videoId ? null : (videoRef.current?.src || (videoUrl && !videoUrl.includes('youtube') && !videoUrl.includes('youtu.be') ? videoUrl : null))}
                youtubeVideoId={videoId || (videoUrl?.match(/(?:youtube\.com\/(?:watch\?.*v=|embed\/|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/)?.[1] ?? null)}
                movieTitle={getResourceName().replace(/^yt:/, '')}
                onCloseReelModal={() => setIsReelModalOpen(false)}
                isGrammarModalOpen={isGrammarModalOpen}
                selectedGrammarPoint={selectedGrammarPoint}
                selectedGrammarSentence={selectedGrammarSentence || currentSubtitle || ''}
                selectedGrammarExtendedContext={getExtendedSubtitleContext(subtitlesForVideo, selectedGrammarSentence || currentSubtitle)}
                learningLanguage={learningLanguage}
                fluentLanguage={fluentLanguage || undefined}
                onCloseGrammarModal={() => {
                    setIsGrammarModalOpen(false);
                    setSelectedGrammarSentence('');
                }}
                isGrammarIndexOpen={isGrammarIndexOpen}
                videoGrammarMatches={videoGrammarMatches}
                onCloseGrammarIndex={() => setIsGrammarIndexOpen(false)}
                onSelectGrammarCue={(match) => {
                    if (videoRef.current) {
                        videoRef.current.currentTime = Math.max(0, match.timestampSeconds);
                    }
                    if (youtubePlayerRef.current) {
                        youtubePlayerRef.current.seekTo(Math.max(0, match.timestampSeconds), true);
                    }
                    setSelectedGrammarPoint(match.grammar);
                    setSelectedGrammarSentence(match.text);
                    setIsGrammarModalOpen(true);
                }}
                isLessonStudioOpen={isLessonStudioOpen}
                isMobile={isMobile}
                videoTitle={videoFileName || fileName || videoId || 'English Video Lesson'}
                mediaSource={videoId ? 'youtube' : 'upload'}
                youtubeId={videoId || ''}
                lessonDuration={duration}
                lessonSubtitles={lessonSubtitles}
                onCloseLessonStudio={() => setIsLessonStudioOpen(false)}
                onSeekToTime={(timeSec) => {
                    if (videoRef.current) {
                        videoRef.current.currentTime = Math.max(0, timeSec);
                    }
                    if (youtubePlayerRef.current) {
                        youtubePlayerRef.current.seekTo(Math.max(0, timeSec), true);
                    }
                }}
            />
        </div>
    );
};

export default VideoPlayer;

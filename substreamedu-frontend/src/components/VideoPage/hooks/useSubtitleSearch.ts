import { useState, useCallback } from 'react';
import { useIntl } from 'react-intl';
import {
    SubtitleService,
    SubDLSubtitle,
    SubDLSearchResult,
    SubtitleWithScore,
} from '../../../services/SubtitleService';
import { parseSRT } from '../../../utils/srtParser';
import { debugError } from '../../../utils/debug';
import {
    extractVideoNameFromUrl,
    cleanSearchTitle,
    formatSrtTimestamp,
    buildSubtitleFileName,
    processSubtitlesWithSyncScore,
    executeSubDLSearch,
} from '../utils/subtitleSearchUtils';

export interface UseSubtitleSearchParams {
    videoId: string | null;
    videoUrl: string;
    learningLanguage: string;
    videoRef: React.RefObject<HTMLVideoElement>;
    duration: number;
    subtitlesForVideo: any[] | null;
    setSubtitlesForVideo: (subs: any[] | null) => void;
    setFileName: (name: string) => void;
    setSelectedSubtitle: (url: string | null) => void;
    sanitizeSubtitles: (subs: any[] | null) => any[] | null;
    /** Answers whether the file is now in the library; the page itself tells about an error. */
    onSubtitleUpload: (file: File) => Promise<boolean>;
    showNotification: (msg: string) => void;
}

export interface UseSubtitleSearchResult {
    isSearchingSubtitles: boolean;
    showSubtitleSearchModal: boolean;
    setShowSubtitleSearchModal: React.Dispatch<React.SetStateAction<boolean>>;
    showFilmSelection: boolean;
    setShowFilmSelection: React.Dispatch<React.SetStateAction<boolean>>;
    openTitleSearch: () => void;
    availableSubtitles: SubtitleWithScore[];
    availableFilms: SubDLSearchResult[];
    searchQueryForFilms: string;
    isTemporarySubtitles: boolean;
    temporarySubtitleInfo: SubtitleWithScore | null;
    searchSubtitlesForVideo: (customQuery?: string | React.MouseEvent) => Promise<void>;
    handleSelectFilmForSubtitles: (film: SubDLSearchResult) => Promise<void>;
    handleQuickTest: (subtitle: SubtitleWithScore) => Promise<void>;
    handleKeepTemporarySubtitles: () => Promise<void>;
    handleDiscardTemporarySubtitles: () => void;
    handleSelectSubtitleFromSearch: (subtitle: SubDLSubtitle) => Promise<void>;
}

export const useSubtitleSearch = ({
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
}: UseSubtitleSearchParams): UseSubtitleSearchResult => {
    const intl = useIntl();
    const [isSearchingSubtitles, setIsSearchingSubtitles] = useState(false);
    const [showSubtitleSearchModal, setShowSubtitleSearchModal] = useState(false);
    const [showFilmSelection, setShowFilmSelection] = useState(false);
    const [availableSubtitles, setAvailableSubtitles] = useState<SubtitleWithScore[]>([]);
    const [availableFilms, setAvailableFilms] = useState<SubDLSearchResult[]>([]);
    const [searchQueryForFilms, setSearchQueryForFilms] = useState('');
    const [isTemporarySubtitles, setIsTemporarySubtitles] = useState(false);
    const [temporarySubtitleInfo, setTemporarySubtitleInfo] = useState<SubtitleWithScore | null>(null);

    const [currentSearchParams, setCurrentSearchParams] = useState<{
        languages: string;
        type: 'movie' | 'tv';
        seasonNumber?: number;
        episodeNumber?: number;
    } | null>(null);

    const searchSubtitlesForVideo = useCallback(async (customQuery?: string | React.MouseEvent) => {
        if (videoId) return;

        const queryStr = typeof customQuery === 'string' ? customQuery.trim() : undefined;
        let videoName = queryStr || sessionStorage.getItem('videoFileName') || extractVideoNameFromUrl(videoUrl);

        if ((!videoName || videoName.toLowerCase() === 'google drive video') && !queryStr) {
            setSearchQueryForFilms('');
            setAvailableFilms([]);
            setShowFilmSelection(true);
            showNotification(intl.formatMessage({ id: 'subSearch.enterTitle', defaultMessage: 'Please enter the movie or series title to find subtitles.' }));
            return;
        }

        if (!videoName) {
            showNotification(intl.formatMessage({ id: 'subSearch.reupload', defaultMessage: 'Please click "Select another video" and upload the video again to enable automatic subtitle search.' }));
            return;
        }

        if (queryStr) {
            sessionStorage.setItem('videoFileName', queryStr);
        }

        const { targetTitle, extractedYear, seasonNumber, episodeNumber, episodeMatch, seriesName, cleanedVideoName } = cleanSearchTitle(videoName);

        setIsSearchingSubtitles(true);
        try {
            const languageSet = new Set<string>(['EN']);
            if (learningLanguage && learningLanguage.toUpperCase() !== 'EN') {
                languageSet.add(learningLanguage.toUpperCase());
            }
            const languages = Array.from(languageSet).join(',');

            setCurrentSearchParams({ languages, type: episodeMatch ? 'tv' : 'movie', seasonNumber, episodeNumber });
            setSearchQueryForFilms(targetTitle);

            let response = await executeSubDLSearch({
                targetTitle,
                languages,
                type: episodeMatch ? 'tv' : 'movie',
                seasonNumber,
                episodeNumber,
                year: extractedYear,
            });

            if (response.results && response.results.length > 1) {
                const firstResult = response.results[0];
                const isYearMatch = !extractedYear || firstResult.year === extractedYear;
                const isNameMatch = firstResult.name.toLowerCase() === targetTitle.toLowerCase() || firstResult.name.toLowerCase() === cleanedVideoName.toLowerCase();

                if (!isYearMatch || !isNameMatch) {
                    setAvailableFilms(response.results);
                    setShowSubtitleSearchModal(false);
                    setShowFilmSelection(true);
                    showNotification(intl.formatMessage({ id: 'subSearch.chooseTitle', defaultMessage: '{count, plural, one {Found # matching title. Please select the correct one.} other {Found # matching titles. Please select the correct one.}}' }, { count: response.results.length }));
                    return;
                }
            }

            if ((!response.subtitles || response.subtitles.length === 0) && episodeMatch) {
                showNotification(intl.formatMessage({ id: 'subSearch.allSeries', defaultMessage: 'No exact match. Searching all "{name}" subtitles...' }, { name: seriesName }));
                response = await SubtitleService.searchSubtitlesSubDL(seriesName, languages, 'tv');
            }

            if ((!response.subtitles || response.subtitles.length === 0) && !episodeMatch) {
                const nameWithoutYear = seriesName.replace(/\s+\d{4}\s*$/i, '').trim();
                if (nameWithoutYear !== seriesName && nameWithoutYear.length > 0) {
                    showNotification(intl.formatMessage({ id: 'subSearch.withoutYear', defaultMessage: 'Searching for "{name}" (without year)...' }, { name: nameWithoutYear }));
                    response = await SubtitleService.searchSubtitlesSubDL(nameWithoutYear, languages, 'movie');
                }
            }

            if (Array.isArray(response.subtitles) && response.subtitles.length > 0) {
                let videoDuration = videoRef.current?.duration || duration || 0;
                if (videoDuration === 0 && videoRef.current) {
                    await new Promise(resolve => setTimeout(resolve, 500));
                    videoDuration = videoRef.current?.duration || 0;
                }

                const videoFileName = sessionStorage.getItem('videoFileName') || cleanedVideoName;
                const { scoredSubtitles, bestScore } = processSubtitlesWithSyncScore(response.subtitles, videoDuration, videoFileName);

                if (bestScore >= 40) {
                    showNotification(intl.formatMessage({ id: 'subSearch.foundSync', defaultMessage: '{count, plural, one {Found # subtitle. Use Quick Test to check sync.} other {Found # subtitles. Use Quick Test to check sync.}}' }, { count: scoredSubtitles.length }));
                } else {
                    showNotification(intl.formatMessage({ id: 'subSearch.foundManual', defaultMessage: '{count, plural, one {Found # subtitle. Sorted by ratings. Test manually.} other {Found # subtitles. Sorted by ratings. Test manually.}}' }, { count: scoredSubtitles.length }));
                }

                setShowFilmSelection(false);
                setAvailableSubtitles(scoredSubtitles);
                setShowSubtitleSearchModal(true);
            } else {
                const looksLikeSeries = /\b(season|series|episode|s\d{1,2}|e\d{1,2})\b/i.test(cleanedVideoName);
                showNotification(
                    !episodeMatch && looksLikeSeries
                        ? intl.formatMessage({ id: 'subSearch.noneSeries', defaultMessage: 'No subtitles found for "{name}". For TV series, rename file to include S01E01 format (e.g., "Show.Name.S01E01.720p.mkv")' }, { name: cleanedVideoName })
                        : intl.formatMessage({ id: 'subSearch.none', defaultMessage: 'No subtitles found for "{name}". Try searching with another title.' }, { name: cleanedVideoName })
                );
                setShowSubtitleSearchModal(false);
                setSearchQueryForFilms(targetTitle);
                setAvailableFilms(response.results || []);
                setShowFilmSelection(true);
            }
        } catch (error) {
            debugError('Error searching subtitles:', error);
            showNotification(intl.formatMessage({ id: 'subSearch.failed', defaultMessage: 'Failed to search for subtitles' }));
        } finally {
            setIsSearchingSubtitles(false);
        }
    }, [videoId, videoUrl, learningLanguage, videoRef, duration, showNotification, intl]);

    const handleSelectFilmForSubtitles = useCallback(async (film: SubDLSearchResult) => {
        setShowFilmSelection(false);
        setIsSearchingSubtitles(true);

        try {
            sessionStorage.setItem('videoFileName', film.name);
            const response = await executeSubDLSearch({
                targetTitle: film.name,
                languages: currentSearchParams?.languages || 'EN',
                type: currentSearchParams?.type || 'movie',
                seasonNumber: currentSearchParams?.seasonNumber,
                episodeNumber: currentSearchParams?.episodeNumber,
                imdbId: film.imdbId || undefined,
                tmdbId: film.tmdbId ? String(film.tmdbId) : undefined,
                sdId: film.sdId,
                year: film.year,
            });

            if (response.subtitles && response.subtitles.length > 0) {
                let videoDuration = videoRef.current?.duration || duration || 0;
                if (videoDuration === 0 && videoRef.current) {
                    await new Promise(resolve => setTimeout(resolve, 500));
                    videoDuration = videoRef.current?.duration || 0;
                }

                const videoFileName = sessionStorage.getItem('videoFileName') || film.name;
                const { scoredSubtitles, bestScore } = processSubtitlesWithSyncScore(response.subtitles, videoDuration, videoFileName);

                showNotification(bestScore >= 40 ? intl.formatMessage({ id: 'subSearch.foundFor', defaultMessage: '{count, plural, one {Found # subtitle for "{name}".} other {Found # subtitles for "{name}".}}' }, { count: scoredSubtitles.length, name: film.name }) : intl.formatMessage({ id: 'subSearch.found', defaultMessage: '{count, plural, one {Found # subtitle. Sorted by ratings.} other {Found # subtitles. Sorted by ratings.}}' }, { count: scoredSubtitles.length }));
                setAvailableSubtitles(scoredSubtitles);
                setShowSubtitleSearchModal(true);
            } else {
                showNotification(intl.formatMessage({ id: 'subSearch.noneUpload', defaultMessage: 'No subtitles found for "{name}". Try uploading manually.' }, { name: film.name }));
                setAvailableSubtitles([]);
            }
        } catch (error) {
            debugError('Error searching subtitles for selected film:', error);
            showNotification(intl.formatMessage({ id: 'subSearch.failed', defaultMessage: 'Failed to search for subtitles' }));
            setAvailableSubtitles([]);
        } finally {
            setIsSearchingSubtitles(false);
        }
    }, [currentSearchParams, videoRef, duration, showNotification, intl]);

    const handleQuickTest = useCallback(async (subtitle: SubtitleWithScore) => {
        try {
            setShowSubtitleSearchModal(false);
            showNotification(intl.formatMessage({ id: 'subSearch.testing', defaultMessage: 'Downloading subtitle for test...' }));

            const subtitleContent = await SubtitleService.downloadSubtitleFromSubDL(subtitle);
            const parsedSubtitles = parseSRT(subtitleContent, subtitle.name);

            setSubtitlesForVideo(sanitizeSubtitles(parsedSubtitles));
            setFileName(subtitle.releaseName || subtitle.name);
            setSelectedSubtitle('quick-test');
            setIsTemporarySubtitles(true);
            setTemporarySubtitleInfo(subtitle);

            setTimeout(() => showNotification(''), 1500);
        } catch (error) {
            debugError('Error quick testing subtitle:', error);
            showNotification(intl.formatMessage({ id: 'subSearch.testFailed', defaultMessage: 'Failed to test subtitles' }));
            setIsTemporarySubtitles(false);
            setTemporarySubtitleInfo(null);
        }
    }, [sanitizeSubtitles, setFileName, setSelectedSubtitle, setSubtitlesForVideo, showNotification, intl]);

    const handleKeepTemporarySubtitles = useCallback(async () => {
        if (!temporarySubtitleInfo || !subtitlesForVideo) return;

        try {
            showNotification(intl.formatMessage({ id: 'subSearch.saving', defaultMessage: 'Saving subtitles...' }));
            const srtContent = (Array.isArray(subtitlesForVideo) ? subtitlesForVideo : []).map((sub, index) => {
                return `${index + 1}\n${formatSrtTimestamp(sub.startTimeMs)} --> ${formatSrtTimestamp(sub.endTimeMs)}\n${sub.text}\n`;
            }).join('\n');

            const baseName = sessionStorage.getItem('videoFileName') || temporarySubtitleInfo.name;
            const file = new File([new Blob([srtContent], { type: 'text/plain' })], buildSubtitleFileName(baseName), { type: 'text/plain' });

            if (!await onSubtitleUpload(file)) {
                showNotification('');
                return;
            }
            setIsTemporarySubtitles(false);
            setTemporarySubtitleInfo(null);
            showNotification(intl.formatMessage({ id: 'subSearch.saved', defaultMessage: 'Subtitles saved!' }));
        } catch (error) {
            debugError('Error keeping subtitles:', error);
            showNotification(intl.formatMessage({ id: 'subSearch.saveFailed', defaultMessage: 'Failed to save subtitles' }));
        }
    }, [temporarySubtitleInfo, subtitlesForVideo, onSubtitleUpload, showNotification, intl]);

    const handleDiscardTemporarySubtitles = useCallback(() => {
        setSubtitlesForVideo(null);
        setSelectedSubtitle(null);
        setIsTemporarySubtitles(false);
        setTemporarySubtitleInfo(null);
        setFileName('');
        showNotification(intl.formatMessage({ id: 'subSearch.discarded', defaultMessage: 'Subtitles discarded. Trying another...' }));
        setTimeout(() => setShowSubtitleSearchModal(true), 500);
    }, [setFileName, setSelectedSubtitle, setSubtitlesForVideo, showNotification, intl]);

    const handleSelectSubtitleFromSearch = useCallback(async (subtitle: SubDLSubtitle) => {
        try {
            setShowSubtitleSearchModal(false);
            showNotification(intl.formatMessage({ id: 'subSearch.downloading', defaultMessage: 'Downloading subtitles...' }));

            const subtitleContent = await SubtitleService.downloadSubtitleFromSubDL(subtitle);
            const baseName = sessionStorage.getItem('videoFileName') || subtitle.name;
            const subFileName = buildSubtitleFileName(baseName);
            const file = new File([new Blob([subtitleContent], { type: 'text/plain' })], subFileName, { type: 'text/plain' });

            const parsedSubtitles = parseSRT(subtitleContent, subtitle.name);
            setSubtitlesForVideo(sanitizeSubtitles(parsedSubtitles));
            setSelectedSubtitle(subFileName);
            setFileName(subFileName);

            if (!await onSubtitleUpload(file)) {
                showNotification('');
                return;
            }
            showNotification(intl.formatMessage({ id: 'subSearch.loaded', defaultMessage: 'Subtitles loaded successfully' }));
        } catch (error) {
            debugError('Error loading subtitle:', error);
            showNotification(intl.formatMessage({ id: 'subSearch.loadFailed', defaultMessage: 'Failed to load subtitles' }));
        }
    }, [onSubtitleUpload, sanitizeSubtitles, setFileName, setSelectedSubtitle, setSubtitlesForVideo, showNotification, intl]);

    /** Opens the title search from the subtitle list. Those subtitles were found, so no "nothing found" state. */
    const openTitleSearch = useCallback(() => {
        if (availableFilms.length === 0) setSearchQueryForFilms('');
        setShowSubtitleSearchModal(false);
        setShowFilmSelection(true);
    }, [availableFilms.length]);

    return {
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
    };
};

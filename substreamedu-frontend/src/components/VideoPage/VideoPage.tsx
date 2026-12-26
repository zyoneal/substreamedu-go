import React, { useEffect, useState, useRef, useContext, useCallback } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { translateKnown } from '../../locales/knownMessages';
import { SubtitleService } from '../../services/SubtitleService';
import { AuthService } from '../../services/AuthService';
import { AuthContext } from '../../store/AuthContext';
import { AnalyticsService } from '../../services/AnalyticsService';
import VideoPlayer from './VideoPlayer';
import { useIntl, FormattedMessage } from 'react-intl';
import { useVideoUpload } from '../../hooks/useVideoUpload';
import { StatusNotification } from './components/StatusNotification';
import { Flight, FlightPlan } from './hall/Flight';
import { VideoHall, VideoSource } from './hall/VideoHall';
import styles from './css/VideoPage.module.css';
import ErrorBoundary from '../ErrorBoundary/ErrorBoundary';

import { ArrowLeft, Users } from 'lucide-react';

import { useRecentVideos } from '../../hooks/useRecentVideos';
import { ONBOARDING_PRESETS, DEFAULT_ONBOARDING_PRESET } from '../../constants/onboardingPresets';
import { usePixzenTheme } from '../HomePage/pixzen/usePixzenTheme';

interface SubtitleDto {
  id: number;
  name: string;
  fileUrl: string;
}

interface VideoPageProps {
  hideGoogleDrive?: boolean;
}

const VideoPage: React.FC<VideoPageProps> = ({ hideGoogleDrive = false }) => {
  usePixzenTheme();
  const intl = useIntl();
  const [searchParams, setSearchParams] = useSearchParams();
  const targetGroupId = searchParams.get('groupId') || undefined;
  const targetGroupName = searchParams.get('groupName') || intl.formatMessage({ id: 'video.group', defaultMessage: 'Group' });
  const { isLoggedIn } = useContext(AuthContext);
  const hasAutoLoadedDemoRef = useRef<boolean>(false);
  const [recentVideos, addRecentVideo, deleteRecentVideo, reloadRecentVideos, pickPlaces] = useRecentVideos();
  const tab = searchParams.get('tab');
  const activeTab: VideoSource = tab === 'upload' || (tab === 'googledrive' && !hideGoogleDrive)
    ? tab : 'youtube';
  const location = useLocation();
  const chooserKey = activeTab !== 'youtube' && !searchParams.get('v') && !searchParams.get('videoUrl')
    ? location.key : undefined;
  const [videoState, videoActions] = useVideoUpload(addRecentVideo, chooserKey);

  // The player that has just closed saved where it stopped.
  useEffect(() => {
    if (videoState.showInfoBlock) reloadRecentVideos();
  }, [videoState.showInfoBlock, reloadRecentVideos]);

  const setActiveTab = (source: VideoSource) => {
    if (source === activeTab) return;
    const params = new URLSearchParams(searchParams);
    if (source === 'youtube') params.delete('tab');
    else params.set('tab', source);
    setSearchParams(params, { replace: true });
  };

  const [isOnboarding, setIsOnboarding] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const urlParams = new URLSearchParams(window.location.search);
    const isDemoRoute = ['/youtube-demo', '/demo', '/movies'].includes(window.location.pathname);
    
    // Onboarding demo mode can be triggered by ?onboarding=true for anyone,
    // or automatically for unauthenticated users on demo routes
    if (urlParams.get('onboarding') === 'true' || (!isLoggedIn && isDemoRoute)) {
      return true;
    }
    return false;
  });

  useEffect(() => {
    const handleCompleted = () => setIsOnboarding(false);
    window.addEventListener('substreamedu:onboarding_completed', handleCompleted);
    return () => window.removeEventListener('substreamedu:onboarding_completed', handleCompleted);
  }, []);

  useEffect(() => {
    const queryVideo = searchParams.get('v') || searchParams.get('videoUrl');
    const queryTime = searchParams.get('t');
    const isOnboardingParam = searchParams.get('onboarding') === 'true';
    const isDemoRoute = typeof window !== 'undefined' && ['/youtube-demo', '/demo', '/movies'].includes(window.location.pathname);

    if (queryTime) {
      sessionStorage.setItem('videoCurrentTime', queryTime);
    }
    if (queryVideo && queryVideo !== videoState.videoUrl) {
      const parsedTime = queryTime ? parseFloat(queryTime) : undefined;
      videoActions.handleYoutubeUrlLoad(queryVideo, undefined, undefined, parsedTime);
    } else if (!videoState.videoUrl && !hasAutoLoadedDemoRef.current && (isOnboardingParam || isDemoRoute)) {
      hasAutoLoadedDemoRef.current = true;
      videoActions.handleYoutubeUrlLoad(
        DEFAULT_ONBOARDING_PRESET.url,
        DEFAULT_ONBOARDING_PRESET.title,
        DEFAULT_ONBOARDING_PRESET.thumbnailUrl,
        DEFAULT_ONBOARDING_PRESET.startTime
      );
    }
  }, [searchParams, videoActions, videoState.videoUrl, isLoggedIn]);

  const handleSelectAnotherVideo = useCallback(() => {
    hasAutoLoadedDemoRef.current = true;
    videoActions.handleSelectAnotherVideo();
    if (searchParams.has('v') || searchParams.has('videoUrl') || searchParams.has('t')) {
      const nextParams = new URLSearchParams(searchParams);
      nextParams.delete('v');
      nextParams.delete('videoUrl');
      nextParams.delete('t');
      setSearchParams(nextParams, { replace: true });
    }
  }, [videoActions, searchParams, setSearchParams]);

  const [flight, setFlight] = useState<FlightPlan | null>(null);
  const [subtitles, setSubtitles] = useState<SubtitleDto[]>([]);
  const [subtitleUploadStatus, setSubtitleUploadStatus] = useState<{ type: 'success' | 'error' | 'info'; text: string; needsSignIn?: boolean } | null>(null);

  useEffect(() => {
    const checkStorage = () => {
      const storedVideoUrl = sessionStorage.getItem('videoUrl');
      if (!storedVideoUrl) {
        sessionStorage.removeItem('subtitleName');
        sessionStorage.removeItem('videoSubtitles');
        return;
      }
    };

    checkStorage();
    fetchSubtitles();

    window.addEventListener('storage', checkStorage);
    return () => window.removeEventListener('storage', checkStorage);
  }, []);

  useEffect(() => {
    const handleBeforeUnload = () => {
      sessionStorage.removeItem('videoUrl');
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, []);

  useEffect(() => {
    // The room starts under the header; nobody should watch the page travel to it.
    if (videoState.videoUrl) window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [videoState.videoUrl]);

  useEffect(() => {
    if (videoState.videoUrl) {
      AnalyticsService.trackOpenPlayer({
        source: activeTab,
        videoUrl: videoState.videoUrl,
        hasSubtitles: subtitles.length > 0,
      });
    }
  }, [videoState.videoUrl, activeTab, subtitles.length]);

  const fetchSubtitles = async () => {
    if (!AuthService.getUserEmail()) {
      setSubtitles([]);
      return;
    }
    try {
      const subtitles = await SubtitleService.fetchAllSubtitles();
      setSubtitles(subtitles);
    } catch (err) {
      console.error('Failed to fetch subtitles:', err);
    }
  };

  const validateFileName = (fileName: string): string => {
    const validNameRegex = /^[a-zA-Z0-9._-]+$/;
    if (!validNameRegex.test(fileName)) {
      return intl.formatMessage({ id: 'validation.invalidFileName', defaultMessage: 'Invalid file name. Use only letters, numbers, dots, underscores, and hyphens.' });
    }
    if (fileName.length > 50) {
      return intl.formatMessage({ id: 'validation.fileNameTooLong', defaultMessage: 'File name is too long. Maximum 50 characters.' });
    }
    return '';
  };

  /** Answers whether the file is now in the library. */
  const handleSubtitleUpload = async (file: File): Promise<boolean> => {
    const askToSignIn = () => setSubtitleUploadStatus({ type: 'info', needsSignIn: true, text: intl.formatMessage({
      id: 'room.signInToAdd',
      defaultMessage: 'Sign in to add your subtitles: they are kept in your account.'
    }) });
    if (!AuthService.getUserEmail()) {
      askToSignIn();
      return false;
    }

    const fileNameValidationError = validateFileName(file.name);
    if (fileNameValidationError) {
      videoActions.clearError();
      setSubtitleUploadStatus({ type: 'error', text: fileNameValidationError });
      return false;
    }

    const formData = new FormData();
    formData.append('file', file);

    try {
      await SubtitleService.uploadSubtitles(formData);
      setSubtitleUploadStatus({ type: 'success', text: intl.formatMessage({ id: 'videoPage.subtitleUploaded' }, { fileName: file.name }) });
      fetchSubtitles();

      setTimeout(() => {
        setSubtitleUploadStatus(null);
      }, 3000);
      return true;
    } catch {
      // The session has ended: the answer 401 has just signed the visitor out.
      if (!AuthService.getUserEmail()) {
        askToSignIn();
        return false;
      }
      setSubtitleUploadStatus({ type: 'error', text: intl.formatMessage({
        id: 'videoPage.subtitleUploadError',
        defaultMessage: 'Failed to upload subtitles. Please check the file format and try again.'
      }) });
      setTimeout(() => {
        setSubtitleUploadStatus(null);
      }, 5000);
      return false;
    }
  };

  return (
    <div
      className={`${styles.dashboardContainer} ${!videoState.showInfoBlock ? styles.playerMode : ''} min-h-full flex flex-col`}
    >
      <div className="relative z-10 flex-1 flex flex-col">
        {targetGroupId && !videoState.showInfoBlock && (
          <div className={styles.groupLessonBanner} role="status">
            <div className={styles.groupLessonInfo}>
              <Users size={15} strokeWidth={1.75} aria-hidden="true" />
              <span>
                <strong>{targetGroupName}</strong> · {intl.formatMessage({ id: 'video.groupSaves', defaultMessage: 'Saved words and phrases go directly to this group' })}
              </span>
            </div>
            <Link to={`/groups/${targetGroupId}`} className={styles.groupBackLink}>
              <ArrowLeft size={14} strokeWidth={1.75} aria-hidden="true" />
              {intl.formatMessage({ id: 'video.backToGroup', defaultMessage: 'Back to group' })}
            </Link>
          </div>
        )}
        {videoState.showInfoBlock && (
          <VideoHall
            source={activeTab}
            onSource={setActiveTab}
            hideGoogleDrive={hideGoogleDrive}
            showChannels={!isOnboarding}
            group={targetGroupId ? { id: targetGroupId, name: targetGroupName } : undefined}
            recent={recentVideos}
            places={pickPlaces}
            onForget={deleteRecentVideo}
            state={videoState}
            actions={videoActions}
            onFly={setFlight}
          />
        )}
        {flight && <Flight plan={flight} onEnd={() => setFlight(null)} />}

        {(videoState.uploadStatus || subtitleUploadStatus || videoState.error) && (
          <div className={styles.notifications}>
            {videoState.uploadStatus && (
              <StatusNotification
                type="success"
                message={videoState.uploadStatus}
                onClose={() => { }}
              />
            )}

            {subtitleUploadStatus && (
              <StatusNotification
                type={subtitleUploadStatus.type}
                message={subtitleUploadStatus.text}
                onClose={() => setSubtitleUploadStatus(null)}
                autoClose={!subtitleUploadStatus.needsSignIn}
                // Back to this film: its file is still open in the tab.
                action={subtitleUploadStatus.needsSignIn && (
                  <Link to="/login" state={{ returnUrl: '/videos' }} className={styles.signIn}>
                    <FormattedMessage id="popup.signIn" defaultMessage="Sign in" />
                  </Link>
                )}
              />
            )}

            {videoState.error && (
              <StatusNotification
                type="error"
                message={translateKnown(intl, videoState.error)}
                onClose={videoActions.clearError}
              />
            )}
          </div>
        )}

        {videoState.videoUrl && (
          <div className={`${styles.videoSection} ${isOnboarding ? styles.videoSectionOnboarding : ''}`}>
            <div className={styles.videoPlayerWrapper}>
              <ErrorBoundary>
                <VideoPlayer
                  videoUrl={videoState.videoUrl}
                  mimeType={videoState.mimeType || 'video/mp4'}
                  subtitles={subtitles}
                  onSubtitleSelect={() => { }}
                  fetchSubtitles={fetchSubtitles}
                  onSubtitleUpload={handleSubtitleUpload}
                  isExtractingSubtitles={videoState.isExtractingSubtitles}
                  onSelectAnotherVideo={handleSelectAnotherVideo}
                  isOnboarding={isOnboarding}
                  targetGroupId={targetGroupId}
                  targetGroupName={targetGroupId ? targetGroupName : undefined}
                />
              </ErrorBoundary>
            </div>
            {isOnboarding && (
              <div className={styles.onboardingPresetBar}>
                <span className={styles.presetBarTitle}>
                  <FormattedMessage id="videoPage.tryAnotherVideo" defaultMessage="Try another video:" />
                </span>
                <div className={styles.presetButtons}>
                  {ONBOARDING_PRESETS.map((preset) => {
                    const isCurrent = videoState.videoUrl === preset.url;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          videoActions.handleYoutubeUrlLoad(preset.url, preset.title, preset.thumbnailUrl, preset.startTime);
                        }}
                        className={styles.presetBtn}
                        aria-pressed={isCurrent}
                      >
                        {preset.title}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default VideoPage;

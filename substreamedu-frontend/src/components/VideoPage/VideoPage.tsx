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
import { YouTubeUrlInput } from './components/YouTubeUrlInput';
import { VideoUpload } from './components/VideoUpload';
import { GoogleDriveButton } from './components/GoogleDriveButton';
import { StatusNotification } from './components/StatusNotification';
import { RecommendedChannels } from './components/RecommendedChannels';
import { QuickStartVideoPicks } from './components/QuickStartVideoPicks';
import styles from './css/VideoPage.module.css';
import ErrorBoundary from '../ErrorBoundary/ErrorBoundary';
import { motion } from 'framer-motion';
import { parseDoTags } from '../../utils/textUtils';

import Youtube from 'lucide-react/dist/esm/icons/youtube';
import Upload from 'lucide-react/dist/esm/icons/upload';
import Cloud from 'lucide-react/dist/esm/icons/cloud';
import Trash2 from 'lucide-react/dist/esm/icons/trash-2';
import Play from 'lucide-react/dist/esm/icons/play';
import { ArrowLeft, Users } from 'lucide-react';

import { useRecentVideos, RecentVideo } from '../../hooks/useRecentVideos';
import { ONBOARDING_PRESETS, DEFAULT_ONBOARDING_PRESET } from '../../constants/onboardingPresets';
import { usePixzenTheme } from '../HomePage/pixzen/usePixzenTheme';

type VideoSource = 'youtube' | 'upload' | 'googledrive';

interface SubtitleDto {
  id: number;
  name: string;
  fileUrl: string;
}

const getYouTubeThumbnail = (videoUrl: string, existingThumbnail?: string): string | null => {
  if (existingThumbnail) return existingThumbnail;
  if (!videoUrl) return null;
  const match = videoUrl.match(/(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|watch\?v=|watch\?.+&v=))([\w-]{11})/);
  if (match && match[1]) {
    return `https://i.ytimg.com/vi/${match[1]}/mqdefault.jpg`;
  }
  return null;
};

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
  const videoContainerRef = useRef<HTMLDivElement>(null);
  const hasAutoLoadedDemoRef = useRef<boolean>(false);
  const [recentVideos, addRecentVideo, deleteRecentVideo] = useRecentVideos();
  const tab = searchParams.get('tab');
  const activeTab: VideoSource = tab === 'upload' || (tab === 'googledrive' && !hideGoogleDrive)
    ? tab : 'youtube';
  const location = useLocation();
  const chooserKey = activeTab !== 'youtube' && !searchParams.get('v') && !searchParams.get('videoUrl')
    ? location.key : undefined;
  const [videoState, videoActions] = useVideoUpload(addRecentVideo, chooserKey);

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

  const [subtitles, setSubtitles] = useState<SubtitleDto[]>([]);
  const [subtitleUploadStatus, setSubtitleUploadStatus] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const handleVideoClick = (video: RecentVideo) => {
    if (!video.videoUrl) return;
    videoActions.handleYoutubeUrlLoad(video.videoUrl);
  };

  const handleDeleteVideo = (videoId: string) => {
    deleteRecentVideo(videoId);
  };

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
    if (videoState.videoUrl && videoContainerRef.current) {
      setTimeout(() => {
        const headerOffset = 76;
        const element = videoContainerRef.current;
        if (element) {
          const elementPosition = element.getBoundingClientRect().top;
          const offsetPosition = elementPosition + window.pageYOffset - headerOffset;
          window.scrollTo({
            top: Math.max(0, offsetPosition),
            behavior: 'smooth'
          });
        }
      }, 300);
    }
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

  const handleSubtitleUpload = async (file: File) => {
    const fileNameValidationError = validateFileName(file.name);
    if (fileNameValidationError) {
      videoActions.clearError();
      setSubtitleUploadStatus({ type: 'error', text: fileNameValidationError });
      return;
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
    } catch {
      setSubtitleUploadStatus({ type: 'error', text: intl.formatMessage({
        id: 'videoPage.subtitleUploadError',
        defaultMessage: 'Failed to upload subtitles. Please check the file format and try again.'
      }) });
      setTimeout(() => {
        setSubtitleUploadStatus(null);
      }, 5000);
    }
  };

  const [touchStart, setTouchStart] = useState<number | null>(null);
  const [touchEnd, setTouchEnd] = useState<number | null>(null);

  const minSwipeDistance = 50;

  const onTouchStart = (e: React.TouchEvent) => {
    setTouchEnd(null);
    setTouchStart(e.targetTouches[0].clientX);
  };

  const onTouchMove = (e: React.TouchEvent) => {
    setTouchEnd(e.targetTouches[0].clientX);
  };

  const onTouchEnd = () => {
    if (!touchStart || !touchEnd) return;

    const distance = touchStart - touchEnd;
    const isLeftSwipe = distance > minSwipeDistance;
    const isRightSwipe = distance < -minSwipeDistance;

    if (isLeftSwipe) {
      if (activeTab === 'youtube') setActiveTab('upload');
      else if (activeTab === 'upload' && !hideGoogleDrive) setActiveTab('googledrive');
    } else if (isRightSwipe) {
      if (activeTab === 'googledrive') setActiveTab('upload');
      else if (activeTab === 'upload') setActiveTab('youtube');
    }
  };

  return (
    <div
      className={`${styles.dashboardContainer} ${!videoState.showInfoBlock ? styles.playerMode : ''} min-h-full flex flex-col`}
    >
      <div className="pixzenGrain" aria-hidden="true" />
      <div className={styles.ambientGlow} />
      <div className={`${styles.ambientGlow} ${styles.ambientGlowSecond}`} />
      <div className="relative z-10 flex-1 flex flex-col">
        {targetGroupId && (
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
          <div
            className={styles.contentWrapper}
            onTouchStart={onTouchStart}
            onTouchMove={onTouchMove}
            onTouchEnd={onTouchEnd}
          >
            {/* Apple-Minimalist Top Bar */}
            <div className={styles.topBar}>
              <h1 className={styles.pageTitle}>
                {parseDoTags(intl.formatMessage({
                  id: 'videoPage.uploadContent',
                  defaultMessage: 'Learn with <do>video</do>'
                }), styles.accent)}
              </h1>

              <nav className={styles.tabNav} role="tablist">
                <button
                  onClick={() => setActiveTab('youtube')}
                  className={`${styles.tab} ${activeTab === 'youtube' ? styles.tabActive : ''}`}
                  role="tab"
                  aria-selected={activeTab === 'youtube'}
                >
                  <Youtube size={16} strokeWidth={2} />
                  <span>YouTube</span>
                </button>

                <button
                  onClick={() => setActiveTab('upload')}
                  className={`${styles.tab} ${activeTab === 'upload' ? styles.tabActive : ''}`}
                  role="tab"
                  aria-selected={activeTab === 'upload'}
                >
                  <Upload size={16} strokeWidth={2} />
                  <span>
                    <FormattedMessage id="videoPage.upload" defaultMessage="Upload" />
                  </span>
                </button>

                {!hideGoogleDrive && (
                  <button
                    onClick={() => setActiveTab('googledrive')}
                    className={`${styles.tab} ${activeTab === 'googledrive' ? styles.tabActive : ''}`}
                    role="tab"
                    aria-selected={activeTab === 'googledrive'}
                  >
                    <Cloud size={16} strokeWidth={2} />
                    <span>Google Drive</span>
                  </button>
                )}
              </nav>
            </div>

            <div className={styles.tabContent}>
              {activeTab === 'youtube' && (
                <div className={styles.youtubeTab}>
                  <YouTubeUrlInput
                    value={videoState.youtubeUrlInput}
                    onChange={videoActions.setYoutubeUrlInput}
                    onSubmit={() => videoActions.handleYoutubeUrlLoad(videoState.youtubeUrlInput)}
                    validation={videoState.youtubeValidation}
                    isLoading={videoState.isYoutubeLoading}
                  />

                  <QuickStartVideoPicks
                    onSelectVideo={videoActions.handleYoutubeUrlLoad}
                    disabled={videoState.isYoutubeLoading}
                  />

                  {/* 3. Thumbnails for Recognition & 4. Clear Data Grouping */}
                  {recentVideos.length > 0 && (
                    <section className={styles.recentSection}>
                      <h2 className={styles.sectionTitle}>
                        <FormattedMessage id="videoPage.recentlyWatched" defaultMessage="Recently watched" />
                      </h2>
                      <div className={styles.videoGrid}>
                        {recentVideos.map((video: RecentVideo) => {
                          const thumbnail = getYouTubeThumbnail(video.videoUrl, video.thumbnailUrl);

                          return (
                            <div
                              key={video.id}
                              className={styles.videoCardWrapper}
                            >
                              <button
                                className={styles.videoCard}
                                onClick={() => handleVideoClick(video)}
                                aria-label={intl.formatMessage({ id: 'videoPage.viewButton', defaultMessage: 'View video' })}
                              >
                                <div className={styles.videoThumbnailWrapper}>
                                  {thumbnail ? (
                                    <img
                                      src={thumbnail}
                                      alt={video.name}
                                      className={styles.videoThumbnail}
                                      onError={(e) => {
                                        (e.currentTarget as HTMLElement).style.display = 'none';
                                      }}
                                    />
                                  ) : null}
                                  <div className={styles.videoPlayOverlay}>
                                    <Play size={16} fill="currentColor" />
                                  </div>
                                </div>
                                <div className={styles.videoTextGroup}>
                                  <h3 className={styles.videoTitle}>{video.name}</h3>
                                  <time className={styles.videoDate}>{video.date}</time>
                                </div>
                              </button>
                              <button
                                className={styles.deleteButton}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDeleteVideo(video.id);
                                }}
                                title={intl.formatMessage({ id: 'videoPage.deleteButton', defaultMessage: 'Delete video' })}
                                aria-label={intl.formatMessage({ id: 'videoPage.deleteButton', defaultMessage: 'Delete video' })}
                              >
                                <Trash2 size={15} strokeWidth={2} />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </section>
                  )}

                  {/* 5. Channel Avatars & 6. Spacing/Hierarchy */}
                  {!isOnboarding && <RecommendedChannels />}
                </div>
              )}

              {activeTab === 'upload' && (
                <div className={styles.uploadTab}>
                  <VideoUpload
                    onVideoUpload={videoActions.handleVideoUpload}
                    isLoading={videoState.isYoutubeLoading}
                  />
                </div>
              )}

              {activeTab === 'googledrive' && !hideGoogleDrive && (
                <div className={styles.driveTab}>
                  <GoogleDriveButton
                    onFileSelected={videoActions.handleGoogleDriveLoad}
                    disabled={videoState.isYoutubeLoading}
                  />
                </div>
              )}
            </div>
          </div>
        )}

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
          <motion.div 
            className={`${styles.videoSection} ${isOnboarding ? styles.videoSectionOnboarding : ''}`}
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
          >
            <div ref={videoContainerRef} className={styles.videoPlayerWrapper}>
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
                        className={`${styles.presetBtn} ${isCurrent ? styles.presetBtnActive : ''}`}
                      >
                        {preset.title}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </motion.div>
        )}
      </div>
    </div>
  );
};

export default VideoPage;

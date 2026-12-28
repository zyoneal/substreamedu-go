import React, { useEffect, useRef, useState } from 'react';
import { useIntl } from 'react-intl';
import { Link } from 'react-router-dom';
import { ArrowDown, ArrowLeft, ArrowRight, FolderOpen, HardDrive, Play, Trash2, Youtube } from 'lucide-react';
import { Button } from '../../ui/button';
import type { VideoUploadActions, VideoUploadState } from '../../../hooks/useVideoUpload';
import type { PickPlaces, RecentVideo } from '../../../hooks/useRecentVideos';
import { translateKnown } from '../../../locales/knownMessages';
import { parseDoTags } from '../../../utils/textUtils';
import { useRoomHeader } from '../../LearningPage/room/useRoomHeader';
import { GoogleDriveButton } from '../components/GoogleDriveButton';
import { YouTubeUrlInput } from '../components/YouTubeUrlInput';
import { Channels } from './Channels';
import { FilePanel } from './FilePanel';
import { FlightPlan, planFlight } from './Flight';
import { clock, hallScreens, HallScreen, posterSize } from './hall.logic';
import { leanTo, ScreenQueue } from './ScreenQueue';
import { SubtitleBar } from './SubtitleBar';
import styles from './VideoHall.module.css';

export type VideoSource = 'youtube' | 'upload' | 'googledrive';

const SOURCE_ICONS = { youtube: Youtube, upload: FolderOpen, googledrive: HardDrive };

interface Props {
  source: VideoSource;
  onSource: (source: VideoSource) => void;
  hideGoogleDrive: boolean;
  showChannels: boolean;
  group?: { readonly id: string; readonly name: string };
  recent: readonly RecentVideo[];
  places: PickPlaces;
  onForget: (id: string) => void;
  state: Pick<VideoUploadState, 'youtubeUrlInput' | 'youtubeValidation'>;
  actions: Pick<VideoUploadActions, 'setYoutubeUrlInput' | 'handleYoutubeUrlLoad' | 'handleVideoUpload' | 'handleGoogleDriveLoad'>;
  onFly: (plan: FlightPlan) => void;
}

/** The place where a video is chosen: every source is a room, every video is a screen in it (Spec 201). */
export function VideoHall({ source, onSource, hideGoogleDrive, showChannels, group, recent, places, onForget, state, actions, onFly }: Props) {
  const intl = useIntl();
  const room = source === 'youtube' ? 'video' : 'film';
  useRoomHeader(room);

  const link = state.youtubeUrlInput;
  const screens = hallScreens(recent, link, places);
  const [chosen, setChosen] = useState<string | null>(null);
  const [driveLink, setDriveLink] = useState('');
  const [driveTitle, setDriveTitle] = useState('');
  const watch = useRef<HTMLButtonElement>(null);
  const [dragging, setDragging] = useState(false);
  const view = useRef<HTMLDivElement>(null);
  const picker = useRef<HTMLInputElement>(null);

  const linked = screens[0].kind === 'link' ? screens[0].id : null;
  // A new link always comes forward; when it is cleared, the first screen does.
  useEffect(() => { setChosen(linked); }, [linked]);
  const current = Math.max(0, screens.findIndex(({ id }) => id === chosen));
  const front = screens[current];
  const select = (index: number) => setChosen(screens[(index + screens.length) % screens.length].id);

  const fly = (open: () => void, element = view.current?.querySelector<HTMLElement>('[data-place="front"] button')) => {
    if (element) onFly(planFlight(element, open));
    else open();
  };
  const play = (screen: HallScreen, element?: HTMLElement) => fly(
    () => actions.handleYoutubeUrlLoad(screen.url, screen.title || undefined, screen.thumbnailUrl, screen.startTime), element);
  const openFile = (file: File) => fly(() => actions.handleVideoUpload(file));

  // A file can be dropped anywhere in the hall. The handlers are read when the event comes.
  const drop = useRef({ onSource, openFile });
  drop.current = { onSource, openFile };
  useEffect(() => {
    const withFile = (event: DragEvent) => Array.from(event.dataTransfer?.types ?? []).includes('Files');
    const over = (event: DragEvent) => {
      if (!withFile(event)) return;
      event.preventDefault();
      setDragging(true);
      drop.current.onSource('upload');
    };
    const leave = (event: DragEvent) => { if (!event.relatedTarget) setDragging(false); };
    const put = (event: DragEvent) => {
      if (!withFile(event)) return;
      event.preventDefault();
      setDragging(false);
      const file = event.dataTransfer?.files[0];
      if (file) drop.current.openFile(file);
    };
    window.addEventListener('dragover', over);
    window.addEventListener('dragleave', leave);
    window.addEventListener('drop', put);
    return () => {
      window.removeEventListener('dragover', over);
      window.removeEventListener('dragleave', leave);
      window.removeEventListener('drop', put);
    };
  }, []);

  const step = useRef((_: 1 | -1) => {});
  step.current = way => { if (source === 'youtube') select(current + way); };
  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.defaultPrevented) return;
      if ((event.target as Element | null)?.closest?.('input, textarea, select, [role="dialog"], [role="menu"], [role="tablist"]')) return;
      if (event.key === 'ArrowRight') step.current(1);
      else if (event.key === 'ArrowLeft') step.current(-1);
    };
    window.addEventListener('keydown', press);
    return () => window.removeEventListener('keydown', press);
  }, []);

  const tabs: readonly (readonly [VideoSource, string])[] = [
    ['youtube', 'YouTube'],
    ['upload', intl.formatMessage({ id: 'hall.fileTab', defaultMessage: 'Your file' })],
    ...(hideGoogleDrive ? [] : [['googledrive', 'Google Drive'] as const]),
  ];
  const turnTabs = (event: React.KeyboardEvent) => {
    const currentTab = tabs.findIndex(([id]) => id === source);
    const target = { ArrowRight: currentTab + 1, ArrowLeft: currentTab - 1, Home: 0, End: tabs.length - 1 }[event.key];
    if (target === undefined) return;
    event.preventDefault();
    const next = tabs[(target + tabs.length) % tabs.length][0];
    onSource(next);
    document.getElementById(`tab-${next}`)?.focus();
  };

  const title = {
    youtube: parseDoTags(intl.formatMessage({ id: 'videoPage.uploadContent', defaultMessage: 'Learn with <do>video</do>' }), styles.accent),
    upload: intl.formatMessage({ id: 'videoPage.uploadTitle', defaultMessage: 'Any movie is your lesson' }),
    googledrive: intl.formatMessage({ id: 'hall.driveTitle', defaultMessage: 'A movie from Google Drive' }),
  }[source];
  // A finger cannot drop a file.
  const touch = window.matchMedia?.('(hover: none)')?.matches;
  const poster = source === 'upload'
    ? touch ? intl.formatMessage({ id: 'hall.chooseFile', defaultMessage: 'Choose a file' }) : intl.formatMessage({ id: 'hall.drop', defaultMessage: 'Drop a movie here' })
    : driveTitle.trim() || 'Google Drive';
  const progress = front.kind === 'recent' && front.startTime && front.duration && front.duration > front.startTime
    ? { elapsed: front.startTime, duration: front.duration } : null;
  const about = front.pick
    ? translateKnown(intl, front.pick.description)
    : front.kind === 'recent' ? intl.formatMessage({ id: 'hall.recent', defaultMessage: 'You watched it recently' })
      : intl.formatMessage({ id: 'hall.fromLink', defaultMessage: 'The video from your link' });

  return (
    <>
      <section className={styles.hall} data-room={room} data-source={source} aria-labelledby="hall-title">
        <div className={styles.panel}>
          {group && (
            <div className={styles.group} role="status">
              <span><strong>{group.name}</strong> · {intl.formatMessage({ id: 'video.groupSaves', defaultMessage: 'Saved words and phrases go directly to this group' })}</span>
              <Link to={`/groups/${group.id}`} className={styles.textButton}>
                <ArrowLeft size={18} aria-hidden="true" />{intl.formatMessage({ id: 'video.backToGroup', defaultMessage: 'Back to group' })}
              </Link>
            </div>
          )}
          <div className={styles.tabs} role="tablist" onKeyDown={turnTabs} aria-label={intl.formatMessage({ id: 'hall.sources', defaultMessage: 'Where the video is' })}>
            {tabs.map(([id, label]) => {
              const Icon = SOURCE_ICONS[id];
              return (
                <button key={id} id={`tab-${id}`} type="button" role="tab" aria-selected={id === source} aria-controls="hall-panel" tabIndex={id === source ? 0 : -1} onClick={() => onSource(id)}>
                  <Icon size={20} strokeWidth={1.8} aria-hidden="true" />{label}
                </button>
              );
            })}
          </div>
          <div id="hall-panel" role="tabpanel" aria-labelledby={`tab-${source}`}>
            <h1 id="hall-title">{title}</h1>
            {source === 'youtube' && (
              <YouTubeUrlInput
                value={link}
                onChange={actions.setYoutubeUrlInput}
                onSubmit={() => play(front.kind === 'link' ? front : screens[0])}
                validation={state.youtubeValidation}
              />
            )}
            {source === 'youtube' && showChannels && (
              <a className={styles.jump} href="#channels">
                {intl.formatMessage({ id: 'videoPage.recommendedChannels', defaultMessage: 'Recommended channels' })}
                <ArrowDown size={18} aria-hidden="true" />
              </a>
            )}
            {source === 'upload' && <FilePanel input={picker} onFile={openFile} />}
            {source === 'googledrive' && (
              <GoogleDriveButton link={driveLink} onLinkChange={setDriveLink} title={driveTitle} onTitleChange={setDriveTitle} onFileSelected={(id, name) => fly(() => actions.handleGoogleDriveLoad(id, name))} />
            )}
          </div>
        </div>

        <div
          className={styles.view}
          ref={view}
          key={source}
          onClick={event => {
            // Pressed with a mouse or a finger: no focus frame may stay behind.
            if (event.detail > 0 && document.activeElement instanceof HTMLElement) document.activeElement.blur();
          }}
        >
          {source === 'youtube' ? <>
            <ScreenQueue screens={screens} current={current} onSelect={select} onPlay={play} />
            <div className={styles.caption}>
              <div aria-live="polite" aria-atomic="true">
                <h2 id="selected-video" lang={front.pick ? 'en' : undefined} title={front.title || undefined}>
                  {front.title || intl.formatMessage({ id: 'hall.yourVideo', defaultMessage: 'Your video' })}
                </h2>
                <p className={styles.about}>
                  {front.pick && <strong>{front.pick.level}</strong>}
                  <span>{about}</span>
                </p>
              </div>
              {progress && (
                <div className={styles.progress}>
                  <progress aria-labelledby="selected-video" max={progress.duration} value={progress.elapsed} />
                  <span>{clock(progress.elapsed)} / {clock(progress.duration)}</span>
                </div>
              )}
              <div className={styles.controls}>
                <Button ref={watch} type="button" aria-describedby="selected-video" className={styles.boxButton} onClick={() => play(front)}>
                  <Play size={20} fill="currentColor" strokeWidth={0} aria-hidden="true" />
                  {front.startTime
                    ? intl.formatMessage({ id: 'hall.continue', defaultMessage: 'Continue from {time}' }, { time: clock(front.startTime) })
                    : intl.formatMessage({ id: 'videoPage.watch', defaultMessage: 'Watch' })}
                </Button>
                <span className={styles.steps}>
                  <button type="button" onClick={() => select(current - 1)} aria-label={intl.formatMessage({ id: 'hall.previous', defaultMessage: 'Previous video' })}><ArrowLeft size={24} aria-hidden="true" /></button>
                  <span>{current + 1} / {screens.length}</span>
                  <button type="button" onClick={() => select(current + 1)} aria-label={intl.formatMessage({ id: 'hall.next', defaultMessage: 'Next video' })}><ArrowRight size={24} aria-hidden="true" /></button>
                </span>
                {front.kind === 'recent' && (
                  <button type="button" className={styles.forget}
                    aria-label={intl.formatMessage({ id: 'videoPage.deleteButton', defaultMessage: 'Delete' })}
                    title={intl.formatMessage({ id: 'hall.forget', defaultMessage: 'Remove from recently watched' })}
                    onClick={() => { select(current + 1); onForget(front.id); watch.current?.focus({ preventScroll: true }); }}>
                    <Trash2 size={19} aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>
          </> : (
            <div className={styles.stage} onPointerMove={leanTo}>
              <div className={styles.queue}>
                <div className={styles.screen} data-place="front" data-waiting={dragging}>
                  <span className={styles.shadow} />
                  <span className={styles.top} />
                  <span className={styles.edge} />
                  {source === 'upload' ? (
                    // The panel has the same button for the keyboard and screen readers.
                    <button type="button" className={styles.face} tabIndex={-1} aria-hidden="true" onClick={() => picker.current?.click()}>
                      <span className={styles.poster} style={{ fontSize: `calc(var(--w) * ${posterSize(poster).toFixed(4)})` }}>{poster}</span>
                    </button>
                  ) : (
                    <button type="button" className={styles.face} disabled aria-hidden="true">
                      <span className={styles.poster} style={{ fontSize: `calc(var(--w) * ${posterSize(poster).toFixed(4)})` }}>{poster}</span>
                    </button>
                  )}
                </div>
              </div>
              {source === 'upload' && (
                <SubtitleBar sides={['Ratatouille.2007.mp4', 'The.Office.S01E01.mkv']} bothEnglish
                  label={intl.formatMessage({ id: 'hall.examples', defaultMessage: 'Show the other example of a file name' })} />
              )}
            </div>
          )}
        </div>
      </section>
      {showChannels && source === 'youtube' && <Channels />}
    </>
  );
}

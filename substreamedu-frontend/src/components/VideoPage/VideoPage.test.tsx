import React from 'react';
import { act, createEvent, render, screen, fireEvent, within } from '@testing-library/react';
import { IntlProvider } from 'react-intl';
import { Link, MemoryRouter } from 'react-router-dom';
import VideoPage from './VideoPage';
import { AuthService } from '../../services/AuthService';
import { SubtitleService } from '../../services/SubtitleService';
import { AuthContext } from '../../store/AuthContext';
import { getLocaleMessages } from '../../locales/homeTranslations';


jest.mock('../../services/YouTubeService', () => ({
  ...jest.requireActual('../../services/YouTubeService'),
  YouTubeService: {
    ...jest.requireActual('../../services/YouTubeService').YouTubeService,
    getVideoInfo: jest.fn().mockResolvedValue({ title: 'Test video' }),
  },
}));

jest.mock('../../services/SubtitleService', () => ({
  SubtitleService: {
    fetchAllSubtitles: jest.fn().mockResolvedValue([]),
    uploadSubtitles: jest.fn().mockResolvedValue({}),
  },
}));

jest.mock('../../services/AuthService', () => ({
  AuthService: {
    getToken: jest.fn().mockReturnValue('test-token'),
    getUserEmail: jest.fn().mockReturnValue('test@example.com'),
  },
}));

jest.mock('../../services/AnalyticsService', () => ({
  AnalyticsService: {
    trackEvent: jest.fn(),
    trackOpenPlayer: jest.fn(),
  },
}));

jest.mock('../HomePage/pixzen/usePixzenTheme', () => ({
  usePixzenTheme: jest.fn(),
}));

jest.mock('./VideoPlayer', () => ({
  __esModule: true,
  default: function MockPlayer({ videoUrl, onSelectAnotherVideo, onSubtitleUpload, messages }: { messages?: React.ReactNode; videoUrl: string; onSelectAnotherVideo?: () => void; onSubtitleUpload: (file: File) => Promise<boolean> }) {
    // Like the real player, it saves the position when it closes.
    jest.requireActual('react').useEffect(() => {
      const { isDemoPage, saveRecentPosition } = jest.requireActual('../../hooks/useRecentVideos');
      const isDemo = isDemoPage();
      return () => saveRecentPosition(videoUrl, 15, 600, isDemo);
    }, [videoUrl]);
    return (
      <div data-testid="mock-video-player" data-video-url={videoUrl}>
        {messages}
        <button type="button" onClick={onSelectAnotherVideo}>
          Replace
        </button>
        <button type="button" onClick={() => onSubtitleUpload(new File(['x'], 'film.srt'))}>
          Upload subtitles
        </button>
      </div>
    );
  },
}));

const renderVideoPage = (initialEntry: string) => {
  const url = new URL(`https://substreamedu.com${initialEntry}`);
  Object.defineProperty(window, 'location', {
    writable: true,
    value: url,
  });

  return render(
    <AuthContext.Provider
      value={{
        isLoggedIn: true,
        setIsLoggedIn: jest.fn(),
        authorities: [],
        setAuthorities: jest.fn(),
      }}
    >
      <IntlProvider locale="en" messages={getLocaleMessages('en')}>
        <MemoryRouter initialEntries={[initialEntry]}>
          <Link to="/videos?tab=upload">Movies</Link>
          <Link to="/videos">Videos</Link>
          <VideoPage />
        </MemoryRouter>
      </IntlProvider>
    </AuthContext.Provider>
  );
};

describe('VideoPage Replace button from Resume Watching', () => {
  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
    window.scrollTo = jest.fn();
  });

  it('opens the file chooser tab even with a recent session video', () => {
    const previous = 'https://youtu.be/d9gkFenaKFs';
    sessionStorage.setItem('videoUrl', previous);
    renderVideoPage('/videos?tab=upload');
    expect(screen.getByTestId('video-file')).toBeInTheDocument();
    expect(screen.queryByTestId('mock-video-player')).toBeNull();
    expect(sessionStorage.getItem('videoUrl')).toBe(previous);
    fireEvent.click(screen.getByRole('tab', { name: 'Google Drive' }));
    expect(screen.getByRole('textbox', { name: 'Google Drive video link' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'YouTube' }));
    expect(screen.getByRole('textbox', { name: 'YouTube video URL' })).toBeInTheDocument();
  });

  it('opens Movies from a playing video on the same route', () => {
    const previous = 'https://youtu.be/d9gkFenaKFs';
    sessionStorage.setItem('videoUrl', previous);
    renderVideoPage('/videos');
    expect(screen.getByTestId('mock-video-player')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('link', { name: 'Movies' }));
    expect(screen.getByTestId('video-file')).toBeInTheDocument();
    expect(screen.queryByTestId('mock-video-player')).toBeNull();
    expect(sessionStorage.getItem('videoUrl')).toBe(previous);
  });

  it('switches between Movies and Videos without a page reload', () => {
    renderVideoPage('/videos');
    fireEvent.click(screen.getByRole('link', { name: 'Movies' }));
    expect(screen.getByTestId('video-file')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('link', { name: 'Videos' }));
    expect(screen.getByRole('textbox', { name: 'YouTube video URL' })).toBeInTheDocument();
  });

  it('stays on the video selection screen after clicking Replace when opened with ?videoUrl=...&t=...', () => {
    const videoUrl = 'https://www.youtube.com/watch?v=hsUkTQ1YTOQ';
    renderVideoPage(`/videos?videoUrl=${encodeURIComponent(videoUrl)}&t=42`);

    const player = screen.getByTestId('mock-video-player');
    expect(player).toHaveAttribute('data-video-url', videoUrl);

    fireEvent.click(screen.getByRole('button', { name: 'Replace' }));

    expect(screen.queryByTestId('mock-video-player')).not.toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'YouTube video URL' })).toBeInTheDocument();
  });

  it('stays on the video selection screen after clicking Replace on a demo route', () => {
    renderVideoPage('/youtube-demo');

    expect(screen.getByTestId('mock-video-player')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Replace' }));

    expect(screen.queryByTestId('mock-video-player')).not.toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'YouTube video URL' })).toBeInTheDocument();
  });

  const player = () => screen.queryByTestId('mock-video-player');
  const screens = () => within(screen.getByRole('list', { name: 'Videos to choose from' }));
  const remember = (...videos: object[]) => localStorage.setItem('recentVideos', JSON.stringify(videos));
  const talk = { id: 'r1', name: 'A long talk', date: 'x', videoUrl: 'https://youtu.be/aaaaaaaaaaa', currentTime: 754.8, duration: 3600 };

  it('plays the front screen and brings the others forward first', () => {
    renderVideoPage('/videos');
    expect(screen.getByRole('heading', { level: 2, name: /Comprehensible Input/ })).toBeInTheDocument();

    fireEvent.click(screens().getByRole('button', { name: /Bring forward: 150 Phrasal Verbs/ }));
    expect(player()).toBeNull();
    expect(screen.getByRole('heading', { level: 2, name: /150 Phrasal Verbs/ })).toBeInTheDocument();

    fireEvent.click(screens().getByRole('button', { name: /Play 150 Phrasal Verbs/ }));
    expect(player()).toHaveAttribute('data-video-url', 'https://www.youtube.com/watch?v=d9gkFenaKFs');
  });

  it('walks through the screens with the arrow keys, but not while typing', () => {
    renderVideoPage('/videos');
    fireEvent.keyDown(document.body, { key: 'ArrowLeft' });
    expect(screen.getByRole('heading', { level: 2, name: /BBC 6 Minute/ })).toBeInTheDocument();
    fireEvent.keyDown(screen.getByRole('textbox', { name: 'YouTube video URL' }), { key: 'ArrowRight' });
    expect(screen.getByRole('heading', { level: 2, name: /BBC 6 Minute/ })).toBeInTheDocument();
  });

  it('moves the keyboard focus to the screen that comes forward', () => {
    renderVideoPage('/videos');
    const first = screens().getByRole('button', { name: /Play 4\+ Hours/ });
    first.focus();
    fireEvent.keyDown(first, { key: 'ArrowRight' });
    expect(screens().getByRole('button', { name: /Play 150 Phrasal Verbs/ })).toHaveFocus();
  });

  it('continues the last video from where it was left and keeps the place', () => {
    remember(talk);
    renderVideoPage('/videos');
    fireEvent.click(screen.getByRole('button', { name: 'Continue from 12:34' }));
    expect(player()).toHaveAttribute('data-video-url', talk.videoUrl);
    expect(sessionStorage.getItem('videoCurrentTime')).toBe('754.8');
    expect(JSON.parse(localStorage.getItem('recentVideos') || '')[0]).toMatchObject({ name: 'A long talk', currentTime: 754.8 });
  });

  it('offers to continue right after the player is closed and does not lose the place', () => {
    remember({ ...talk, currentTime: undefined });
    renderVideoPage('/videos');
    fireEvent.click(screen.getByRole('button', { name: 'Watch' }));
    fireEvent.click(screen.getByRole('button', { name: 'Replace' }));

    fireEvent.click(screen.getByRole('button', { name: 'Continue from 0:15' }));
    expect(sessionStorage.getItem('videoCurrentTime')).toBe('15');
    expect(JSON.parse(localStorage.getItem('recentVideos') || '')[0].currentTime).toBe(15);
  });

  it('continues our own video, but never opens it by itself or puts it into the history', () => {
    const { unmount } = renderVideoPage('/videos');
    fireEvent.click(screen.getByRole('button', { name: 'Watch' }));
    expect(sessionStorage.getItem('videoCurrentTime')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Replace' }));
    expect(screen.getByRole('button', { name: 'Continue from 0:15' })).toBeInTheDocument();
    expect(localStorage.getItem('recentVideos')).toBeNull();
    unmount();

    // ADR-089: the way from the dashboard leads to the choice, not into the demo.
    renderVideoPage('/videos');
    expect(player()).toBeNull();
    expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Continue from 0:15' }));
    expect(player()).toHaveAttribute('data-video-url', 'https://www.youtube.com/watch?v=hsUkTQ1YTOQ');
    expect(sessionStorage.getItem('videoCurrentTime')).toBe('15');
  });

  it.each(['/youtube-demo', '/videos?onboarding=true'])('starts the demo at %s from the beginning and keeps no place of it', address => {
    localStorage.setItem('pickPlaces', '{"comprehensible":90}');
    renderVideoPage(address);
    expect(sessionStorage.getItem('videoCurrentTime')).toBe('0');
    fireEvent.click(screen.getByRole('button', { name: 'Replace' }));
    expect(screen.queryByRole('button', { name: /Continue from/ })).toBeNull();
    expect(localStorage.getItem('pickPlaces')).toBe('{"comprehensible":90}');
  });

  it('keeps the places of the other videos when a new one is opened', async () => {
    remember(talk);
    renderVideoPage('/videos');
    const input = screen.getByRole('textbox', { name: 'YouTube video URL' });
    fireEvent.change(input, { target: { value: 'https://youtu.be/ccccccccccc' } });
    // Another tab has saved a later position meanwhile.
    remember({ ...talk, currentTime: 900 });
    await act(async () => { fireEvent.submit(input); });
    const stored = JSON.parse(localStorage.getItem('recentVideos') || '');
    expect(stored.map(({ currentTime }: { currentTime?: number }) => currentTime)).toEqual([undefined, 900]);
  });

  it('forgets a watched video', () => {
    remember(talk);
    renderVideoPage('/videos');
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(screen.queryByText('A long talk')).toBeNull();
    expect(localStorage.getItem('recentVideos')).toBe('[]');
    expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull();
  });

  it('puts the video of a pasted link first and opens it with Enter', async () => {
    renderVideoPage('/videos');
    const input = screen.getByRole('textbox', { name: 'YouTube video URL' });
    fireEvent.change(input, { target: { value: 'https://youtu.be/ccccccccccc' } });
    expect(screen.getByRole('heading', { level: 2, name: 'Your video' })).toBeInTheDocument();
    await act(async () => { fireEvent.submit(input); });
    expect(player()).toHaveAttribute('data-video-url', 'https://youtu.be/ccccccccccc');
  });

  it('explains a wrong link and does not open it', () => {
    renderVideoPage('/videos');
    const input = screen.getByRole('textbox', { name: 'YouTube video URL' });
    fireEvent.change(input, { target: { value: 'https://example.com' } });
    expect(screen.getByRole('alert')).toHaveTextContent('valid YouTube URL');
    fireEvent.submit(input);
    expect(player()).toBeNull();
  });

  it('opens a file dropped anywhere in the hall', () => {
    URL.createObjectURL = jest.fn(() => 'blob:movie');
    renderVideoPage('/videos');
    const file = new File(['x'], 'Ratatouille.2007.mp4', { type: 'video/mp4' });
    const dataTransfer = { types: ['Files'], files: [file] };
    const over = createEvent.dragOver(document.body, { dataTransfer });
    fireEvent(document.body, over);
    expect(over.defaultPrevented).toBe(true);
    expect(screen.getByRole('heading', { level: 1, name: 'Any movie is your lesson' })).toBeInTheDocument();
    fireEvent.drop(document.body, { dataTransfer });
    expect(player()).toHaveAttribute('data-video-url', 'blob:movie');
  });

  it('rolls the subtitle to English once and back to the meaning on a press', () => {
    jest.useFakeTimers();
    try {
      renderVideoPage('/videos');
      const roll = screen.getByRole('button', { name: 'Turn the subtitle to its translation' });
      expect(roll).toHaveAttribute('aria-pressed', 'true');
      act(() => { jest.advanceTimersByTime(20000); });
      expect(roll).toHaveAttribute('aria-pressed', 'false');
      fireEvent.click(roll);
      expect(roll).toHaveAttribute('aria-pressed', 'true');
    } finally {
      jest.useRealTimers();
    }
  });

  it('links the chooser to the suggested channels and back to the URL field', () => {
    renderVideoPage('/videos');
    expect(document.querySelector('a[href="#channels"]')).toBeInTheDocument();
    expect(document.getElementById('channels')).toHaveAccessibleName('Recommended channels');
    expect(document.querySelector('a[href="#youtube-url"]')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'YouTube video URL' })).toHaveAttribute('id', 'youtube-url');
  });

  it('announces a new screen and shows the saved progress even without a picture', () => {
    remember(talk);
    renderVideoPage('/videos');
    expect(screen.getByRole('progressbar')).toHaveAttribute('max', '3600');
    expect(screen.getByRole('progressbar')).toHaveAttribute('value', '754.8');
    fireEvent.click(screen.getByRole('button', { name: 'Next video' }));
    expect(screen.queryByRole('progressbar')).toBeNull();
    expect(screen.getByRole('heading', { name: /Comprehensible Input/ }).closest('[aria-live]')).toHaveAttribute('aria-live', 'polite');
  });

  it('uses the timestamp pasted by the viewer ahead of the last position', async () => {
    remember(talk);
    renderVideoPage('/videos');
    const field = screen.getByRole('textbox', { name: 'YouTube video URL' });
    fireEvent.change(field, { target: { value: talk.videoUrl + '?t=1m22s' } });
    await act(async () => { fireEvent.submit(field); });
    expect(sessionStorage.getItem('videoCurrentTime')).toBe('82');
  });

  it('explains blocked clipboard access and keeps keyboard input ready', async () => {
    renderVideoPage('/videos');
    const field = screen.getByRole('textbox', { name: 'YouTube video URL' });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /paste.*clipboard/i })); });
    expect(field).toHaveFocus();
    expect(field).toHaveAccessibleDescription(/paste.*manually/i);
    fireEvent.change(field, { target: { value: talk.videoUrl } });
    expect(field).not.toHaveAccessibleDescription(/manually/i);
  });

  it('does not overwrite a URL typed while clipboard permission was pending', async () => {
    let finish!: (text: string) => void;
    const readText = jest.fn(() => new Promise<string>(resolve => { finish = resolve; }));
    const original = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { readText } });
    try {
      renderVideoPage('/videos');
      const field = screen.getByRole('textbox', { name: 'YouTube video URL' });
      fireEvent.click(screen.getByRole('button', { name: /paste.*clipboard/i }));
      fireEvent.change(field, { target: { value: talk.videoUrl } });
      await act(async () => { finish('https://youtu.be/bbbbbbbbbbb'); });
      expect(field).toHaveValue(talk.videoUrl);
    } finally {
      if (original) Object.defineProperty(navigator, 'clipboard', original);
      else Reflect.deleteProperty(navigator, 'clipboard');
    }
  });

  it('keeps a Drive draft across sources and describes an invalid link', () => {
    renderVideoPage('/videos?tab=googledrive');
    const field = () => screen.getByRole('textbox', { name: 'Google Drive video link' });
    fireEvent.change(field(), { target: { value: 'https://example.com' } });
    expect(field()).toHaveAccessibleDescription(/valid Google Drive/i);
    fireEvent.click(screen.getByRole('tab', { name: 'YouTube' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Google Drive' }));
    expect(field()).toHaveValue('https://example.com');
    fireEvent.click(screen.getByRole('button', { name: /clear input/i }));
    expect(field()).toHaveFocus();
    expect(field()).toHaveValue('');
  });

  it('respects a manual turn before the introduction ends', () => {
    jest.useFakeTimers();
    try {
      renderVideoPage('/videos');
      const roll = screen.getByRole('button', { name: 'Turn the subtitle to its translation' });
      fireEvent.click(roll);
      fireEvent.click(roll);
      act(() => { jest.advanceTimersByTime(2000); });
      expect(roll).toHaveAttribute('aria-pressed', 'true');
    } finally {
      jest.useRealTimers();
    }
  });

  it('shows the class the words go to', () => {
    renderVideoPage('/videos?groupId=7&groupName=B1');
    expect(screen.getByRole('link', { name: 'Back to group' })).toHaveAttribute('href', '/groups/7');
  });

  describe('subtitles that did not get into the library', () => {
    const upload = jest.mocked(SubtitleService.uploadSubtitles);
    const email = jest.mocked(AuthService.getUserEmail);
    const send = async () => {
      upload.mockClear();
      renderVideoPage('/videos?v=https://youtu.be/ccccccccccc');
      await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Upload subtitles' })); });
    };
    const signIn = () => screen.queryByRole('link', { name: 'Sign in' });
    beforeEach(() => {
      email.mockReturnValue('test@example.com');
      jest.mocked(SubtitleService.fetchAllSubtitles).mockResolvedValue([]);
    });

    it('ask a guest to sign in and do not blame the file', async () => {
      email.mockReturnValue(null);
      await send();
      expect(upload).not.toHaveBeenCalled();
      expect(screen.getByText(/^Sign in to add your subtitles/)).toBeInTheDocument();
      expect(signIn()).toHaveAttribute('href', '/login');
      // The player places it: a plate over the page would cover the buttons.
      expect(screen.getByTestId('mock-video-player')).toContainElement(signIn());
      expect(document.querySelector('.notifications')).toBeNull();
      expect(screen.queryByText(/check the file format/)).toBeNull();
    });

    it('ask to sign in when the session has ended', async () => {
      upload.mockImplementationOnce(async () => {
        email.mockReturnValue(null);
        throw new Error('401');
      });
      await send();
      expect(signIn()).toBeInTheDocument();
      expect(screen.queryByText(/check the file format/)).toBeNull();
    });

    it('tell about the file when the visitor is signed in', async () => {
      upload.mockRejectedValueOnce(new Error('500'));
      await send();
      expect(screen.getByText(/check the file format/)).toBeInTheDocument();
      expect(signIn()).toBeNull();
    });
  });
});

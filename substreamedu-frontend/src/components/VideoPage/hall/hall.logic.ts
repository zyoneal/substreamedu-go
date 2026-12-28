import type { IntlShape } from 'react-intl';
import type { PickPlaces, RecentVideo } from '../../../hooks/useRecentVideos';
import { CURATED_VIDEOS, CuratedVideo } from '../../../constants/curatedVideos';
import { validateYouTubeUrl } from '../../../utils/youtubeValidation';

export interface HallScreen {
  readonly id: string;
  /** Where the video comes from: the pasted link, the history, or our own choice for a start. */
  readonly kind: 'link' | 'recent' | 'pick';
  readonly url: string;
  /** Empty while only the link is known. */
  readonly title: string;
  readonly thumbnailUrl?: string;
  /** Pictures from the best to the one that always exists. */
  readonly pictures: readonly string[];
  readonly startTime?: number;
  readonly duration?: number;
  readonly pick?: CuratedVideo;
}

const videoIdOf = (url: string) => validateYouTubeUrl(url).videoId;

function picturesOf(url: string, known?: string): string[] {
  const id = videoIdOf(url);
  const own = id ? [`https://i.ytimg.com/vi/${id}/maxresdefault.jpg`, `https://i.ytimg.com/vi/${id}/hqdefault.jpg`] : [];
  return known && !own.length ? [known] : own;
}

/** The name the history gets before the real title is known. */
const UNNAMED = /^YouTube( \([\w-]{11}\)| Video)$/;

/** The first seconds are not worth continuing from. */
const placeOf = (seconds?: number) => seconds && seconds > 5 ? seconds : undefined;

/** Shared YouTube links use either seconds or a compound time, e.g. t=1h2m3s. */
function linkedTime(link: string): number | undefined {
  const params = new URL(link).searchParams;
  const time = params.get('t') ?? params.get('start');
  if (!time) return undefined;
  const parts = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/.exec(time);
  if (!parts) return undefined;
  const seconds = Number(parts[1] || 0) * 3600 + Number(parts[2] || 0) * 60 + Number(parts[3] || 0);
  return Number.isSafeInteger(seconds) ? seconds : undefined;
}

/** The screens from the front to the back: the pasted link, what was watched last, videos for a start. */
export function hallScreens(recent: readonly RecentVideo[], link: string, places: PickPlaces = {}): HallScreen[] {
  const history = recent.filter(({ videoUrl }) => videoUrl).map((video): HallScreen => ({
    id: video.id,
    kind: 'recent',
    url: video.videoUrl,
    title: UNNAMED.test(video.name) ? '' : video.name,
    thumbnailUrl: video.thumbnailUrl,
    pictures: picturesOf(video.videoUrl, video.thumbnailUrl),
    startTime: placeOf(video.currentTime),
    duration: video.duration,
  }));
  const picks = CURATED_VIDEOS.map((pick): HallScreen => ({
    id: pick.id,
    kind: 'pick',
    url: pick.url,
    title: pick.title,
    thumbnailUrl: pick.thumbnailUrl,
    pictures: picturesOf(pick.url),
    startTime: placeOf(places[pick.id]),
    pick,
  }));
  const known = [...history, ...picks];
  const pasted = videoIdOf(link);
  if (!pasted) return known;
  // A link to a video that already stands here brings its screen to the front.
  const same = known.find(({ url }) => videoIdOf(url) === pasted);
  const front: HallScreen = {
    ...same, id: `link-${pasted}`, kind: 'link', url: link.trim(), title: same?.title ?? '', pictures: picturesOf(link),
    startTime: linkedTime(link) ?? same?.startTime,
  };
  return [front, ...known.filter(screen => screen !== same)];
}

/** 754 → 12:34, 3725 → 1:02:05 */
export function clock(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  const pair = (value: number) => String(value).padStart(2, '0');
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor(whole / 60) % 60;
  return hours ? `${hours}:${pair(minutes)}:${pair(whole % 60)}` : `${minutes}:${pair(whole % 60)}`;
}

/** Width of an average extra condensed capital, as a share of the letter size. */
const LETTER = 0.47;
const lengthOf = (text: string) => Array.from(text).length;

/** Letter size on the subtitle, as a share of the screen width, in one row or two. */
export function subtitleSize(text: string): { readonly size: number; readonly rows: 1 | 2 } {
  const one = 0.92 / (Math.max(1, lengthOf(text)) * LETTER);
  if (one >= 0.075) return { size: Math.min(0.12, one), rows: 1 };
  return { size: 0.062, rows: 2 };
}

/** Letter size of a text written on the screen above the subtitle, as a share of the screen width. */
export function posterSize(text: string): number {
  const longest = Math.max(1, ...text.split(/[\s-]+/).map(lengthOf));
  return Math.min(0.15, 0.84 / (longest * LETTER), Math.sqrt(0.13 / (Math.max(1, lengthOf(text)) * LETTER)));
}

/** Both sides of the subtitle that stands before the first screen. */
export function linePair(pick: CuratedVideo, intl: IntlShape): readonly [string, string] {
  const lines: Record<string, string> = {
    comprehensible: intl.formatMessage({ id: 'hall.line.comprehensible', defaultMessage: 'Listening comes first' }),
    phrasalVerbs: intl.formatMessage({ id: 'hall.line.phrasalVerbs', defaultMessage: 'Is it clear so far?' }),
    masterclass: intl.formatMessage({ id: 'hall.line.masterclass', defaultMessage: 'What is your opinion?' }),
    bbc: intl.formatMessage({ id: 'hall.line.bbc', defaultMessage: 'So you love coffee?' }),
  };
  return [pick.line.replace(/\.$/, ''), lines[pick.id]];
}

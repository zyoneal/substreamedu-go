import { currentPilot } from './firstLesson';
import { axiosService } from './AxiosService';
import { urls } from '../constants/urls';
import { debugLog } from '../utils/debug';

export interface UTMParams {
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
  utm_term?: string;
  utm_content?: string;
  ref?: string;
  [key: string]: string | undefined;
}

export interface OpenPlayerProps {
  source: 'youtube' | 'upload' | 'googledrive' | 'onboarding' | 'demo';
  /** @deprecated Stripped before transmission to avoid storing personal media URLs. */
  videoUrl?: string;
  /** @deprecated Stripped before transmission to avoid storing personal media titles. */
  videoTitle?: string;
  hasSubtitles?: boolean;
}

export interface SelectWordProps {
  /** @deprecated Stripped before transmission to avoid storing personal text. */
  text?: string;
  isSingleWord: boolean;
  /** @deprecated Stripped before transmission to avoid storing personal sentences. */
  sentence?: string;
  source?: string;
  format?: string;
}

export interface SaveWordProps {
  /** @deprecated Stripped before transmission to avoid storing personal text. */
  text?: string;
  /** @deprecated Stripped before transmission to avoid storing personal translations. */
  translation?: string;
  /** @deprecated Stripped before transmission to avoid storing personal resource names. */
  resourceName?: string;
  source?: string;
  format?: string;
  status: 'attempt' | 'success' | 'failed' | 'guest_blocked';
  eventId?: string;
}

export interface ReviewWordProps {
  status: 'attempt' | 'success' | 'failed' | 'conflict';
  rating?: number | 'remember' | 'forgot';
  reviewId?: string;
  format?: string;
  source?: string;
}

export interface ReturnD2Props {
  userId: string;
  signupDate?: string;
  daysSinceSignup?: number;
}

const UTM_STORAGE_KEY = 'substreamedu_utm_params';
const ANON_ID_STORAGE_KEY = 'substreamedu_anonymous_id';

const ALLOWED_SOURCES = new Set([
  'youtube',
  'upload',
  'googledrive',
  'onboarding',
  'demo',
  'video',
  'video_player',
  'book',
  'text',
  'song',
  'subtitle',
  'flashcards',
  'active_practice',
  'pending_autosave',
]);

const sanitizeSource = (raw?: string): string | undefined => {
  if (!raw) return undefined;
  const normalized = raw.trim().toLowerCase();
  return ALLOWED_SOURCES.has(normalized) ? normalized : 'content';
};

const getTimezoneOffsetMin = (): number => {
  try {
    // JS getTimezoneOffset returns inverted sign (UTC+2 -> -120). Negate to standard UTC offset (+120).
    const offset = -new Date().getTimezoneOffset();
    if (!Number.isFinite(offset)) return 0;
    return Math.max(-720, Math.min(840, Math.round(offset)));
  } catch {
    return 0;
  }
};

const getLocalDateString = (): string => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const createEventId = (): string => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `evt_${Date.now()}_${Math.random().toString(36).substring(2, 11)}`;
};

const getStoredUTMs = (): UTMParams => {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(UTM_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
};

const captureAndPersistUTMs = (): UTMParams => {
  if (typeof window === 'undefined') return {};
  try {
    const params = new URLSearchParams(window.location.search);
    const utmKeys = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'ref'];
    const freshUtms: UTMParams = {};
    let hasFresh = false;

    utmKeys.forEach((key) => {
      const val = params.get(key);
      if (val) {
        freshUtms[key] = val;
        hasFresh = true;
      }
    });

    if (hasFresh) {
      const existing = getStoredUTMs();
      const merged = { ...existing, ...freshUtms };
      localStorage.setItem(UTM_STORAGE_KEY, JSON.stringify(merged));
      return merged;
    }
  } catch {
    // Graceful degradation on localStorage disabled
  }
  return getStoredUTMs();
};

const getOrCreateAnonymousId = (): string => {
  if (typeof window === 'undefined') return 'server_side';
  try {
    let anonId = localStorage.getItem(ANON_ID_STORAGE_KEY);
    if (!anonId) {
      anonId = `anon_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
      localStorage.setItem(ANON_ID_STORAGE_KEY, anonId);
    }
    return anonId;
  } catch {
    return 'fallback_anon';
  }
};

const sendBackendEvent = async (
  eventName: string,
  properties: Record<string, any> = {},
  eventId?: string,
): Promise<void> => {
  const anonymousId = getOrCreateAnonymousId();
  const utms = getStoredUTMs();
  const timezoneOffsetMin = getTimezoneOffsetMin();

  // Identity (userId) is never sent in the payload; the backend derives it
  // strictly from the verified Authorization JWT header (Zero-Trust).
  const payload = {
    event: eventName,
    eventId: eventId || createEventId(),
    anonymousId,
    timezoneOffsetMin,
    properties: {
      ...utms,
      ...properties,
      timezoneOffsetMin,
      localDate: getLocalDateString(),
      timestamp: new Date().toISOString(),
      pathname: typeof window !== 'undefined' ? window.location.pathname : '',
    },
  };

  debugLog(`[Analytics] ${eventName}:`, payload);

  try {
    await axiosService.post(urls.auth.events, payload);
  } catch (err) {
    debugLog(`[Analytics] Non-fatal delivery failed for ${eventName}:`, err);
  }
};

export const AnalyticsService = {
  init: (): void => {
    captureAndPersistUTMs();
    getOrCreateAnonymousId();
    AnalyticsService.trackFirstLesson('visit');
    debugLog('[Analytics] Native analytics service initialized');
  },

  identify: (userId: string, traits: Record<string, any> = {}): void => {
    if (!userId) return;
    debugLog('[Analytics] User identified:', userId, traits);
  },

  reset: (): void => {
    debugLog('[Analytics] Reset session');
  },

  trackFirstLesson: (status: 'exposure' | 'translation' | 'visit'): void => {
    const format = currentPilot();
    if (format) sendBackendEvent('first_lesson', { format, status });
  },

  trackSignup: (method: 'google' | 'otp', _email?: string, extra: Record<string, any> = {}): void => {
    const { email: _ignoredEmail, ...safeExtra } = extra;
    sendBackendEvent('signup', {
      method,
      ...safeExtra,
    });
  },

  trackOpenPlayer: (props: OpenPlayerProps): void => {
    sendBackendEvent('open_player', {
      source: sanitizeSource(props.source),
      format: props.source,
      hasSubtitles: Boolean(props.hasSubtitles),
    });
  },

  trackSelectWord: (props: SelectWordProps): void => {
    sendBackendEvent('select_word', {
      isSingleWord: Boolean(props.isSingleWord),
      source: sanitizeSource(props.source),
      format: props.format || 'subtitle',
    });
  },

  trackSaveWord: (props: SaveWordProps): void => {
    sendBackendEvent(
      'save_word',
      {
        status: props.status,
        source: sanitizeSource(props.source),
        format: props.format || 'dictionary',
      },
      props.eventId,
    );
  },

  trackReviewWord: (props: ReviewWordProps): void => {
    const eventId = props.reviewId ? `rev_${props.reviewId}_${props.status}` : undefined;
    sendBackendEvent(
      'review_word',
      {
        status: props.status,
        rating: props.rating,
        reviewId: props.reviewId,
        format: props.format || 'flashcards',
        source: sanitizeSource(props.source) || 'flashcards',
      },
      eventId,
    );
  },

  trackReturnD2: (props: ReturnD2Props): void => {
    sendBackendEvent('return_d2', {
      daysSinceSignup: props.daysSinceSignup,
    });
  },

  trackOnboardingHintShown: (props: Record<string, any> = {}): void => {
    sendBackendEvent('onboarding_hint_shown', {
      source: sanitizeSource(props.source),
    });
  },

  trackOnboardingHintDismissed: (reason: string = 'selection'): void => {
    sendBackendEvent('onboarding_hint_dismissed', { reason });
  },

  /**
   * @deprecated Retention (D1/D7/D30) is computed server-side from confirmed
   * learning actions in the learner's local calendar day. Retained as a no-op
   * for backward compatibility with existing callers.
   */
  checkAndTrackReturnD2: (_userId: string, _createdAtInput?: string | Date | null): void => {
    // Intentionally no-op: page opens and localStorage dates must not drive retention.
  },
};

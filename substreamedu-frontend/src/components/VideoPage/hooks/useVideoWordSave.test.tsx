import React, { useState } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useSubtitleTranslation } from './useSubtitleTranslation';
import { useVideoOnboarding } from './useVideoOnboarding';
import { usePendingWordAutoSave } from '../../../hooks/usePendingWordAutoSave';
import { AnalyticsService } from '../../../services/AnalyticsService';
import { AuthService } from '../../../services/AuthService';
import { GuestLimitService } from '../../../services/GuestLimitService';
import { SubtitleService } from '../../../services/SubtitleService';
import { buildVideoJumpUrl } from '../../../utils/videoTimestampUtils';
import type { DictionaryItem } from '../types';

jest.mock('../../../services/AuthService', () => ({ AuthService: { getUserEmail: jest.fn() } }));
jest.mock('../../../services/AnalyticsService', () => ({ AnalyticsService: { trackSaveWord: jest.fn(), trackSelectWord: jest.fn(), trackFirstLesson: jest.fn() } }));
jest.mock('../../../services/DictionaryService', () => ({ DictionaryService: {} }));
jest.mock('../../../services/SubtitleService', () => ({
    SubtitleService: { processHighlightedTextAfterTranslation: jest.fn(), getTranslationProd: jest.fn() },
}));
jest.mock('react-intl', () => ({ useIntl: () => ({ formatMessage: (m: { defaultMessage: string }) => m.defaultMessage }) }));

const post = jest.mocked(SubtitleService.processHighlightedTextAfterTranslation);
const track = jest.mocked(AnalyticsService.trackSaveWord);
const email = jest.mocked(AuthService.getUserEmail);
const statuses = () => track.mock.calls.map(([event]) => event.status);
const completed = 'substreamedu_onboarding_completed';
const saved = {
    id: 42, resourceName: 'film', highlightedText: 'rain', translatedText: 'дождь',
    definition: '', context: 'I like rain.',
};
const prior = { ...saved, id: 1, highlightedText: 'sun' };
const other = { ...saved, id: 2, highlightedText: 'snow' };

function setup(guest = false, group?: { mutate: jest.Mock; isPending: boolean }, cueStartMs?: number) {
    const notify = jest.fn();
    const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
    const wrapper = ({ children }: React.PropsWithChildren) =>
        <QueryClientProvider client={client}>{children}</QueryClientProvider>;
    email.mockReturnValue(guest ? null : 'student');
    const hook = renderHook(({ loggedIn }) => {
        const [items, setItems] = useState<DictionaryItem[]>([prior]);
        const [highlights, setHighlights] = useState<DictionaryItem[]>([other]);
        const guide = useVideoOnboarding({
            videoUrl: '', videoId: null, isLoggedIn: loggedIn, isPopoverOpen: false, isOnboardingProp: true,
        });
        const auto = usePendingWordAutoSave(loggedIn);
        const player = useSubtitleTranslation({
            currentSubtitle: saved.context,
            currentCueStartMs: cueStartMs,
            videoUrl: sessionStorage.getItem('videoUrl') ?? '',
            subtitlesForVideo: cueStartMs === undefined ? [] : [
                { text: saved.context, startTimeMs: 1000 },
                { text: saved.context, startTimeMs: cueStartMs },
            ], fluentLanguage: 'ru', learningLanguage: 'en',
            isMobile: false, getResourceName: () => 'film', isMountedRef: { current: true },
            pauseVideo: jest.fn(), playVideo: jest.fn(), showNotification: notify,
            setOnboardingStep: guide.setOnboardingStep, dictionaryItems: items,
            setDictionaryItems: setItems, setHighlightedWords: setHighlights, customSaveWordMutation: group,
        });
        return { ...player, ...auto, guide, items, highlights, setHighlights, setItems };
    }, { wrapper, initialProps: { loggedIn: !guest } });
    act(() => {
        hook.result.current.setSelectedText(saved.highlightedText);
        hook.result.current.setSelectedSentence(saved.context);
        hook.result.current.setIsPopoverOpen(true);
        hook.result.current.setShowSubmitButton(true);
    });
    return { ...hook, notify };
}

beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    jest.resetAllMocks();
});

it('waits for confirmation, guards rapid clicks and replaces the provisional entry', async () => {
    let finish!: (item: DictionaryItem) => void;
    post.mockReturnValue(new Promise(resolve => { finish = resolve; }));
    const { result, notify } = setup();
    act(() => result.current.saveToDict());
    await waitFor(() => expect(post).toHaveBeenCalledTimes(1));
    expect(statuses()).toEqual(['attempt']);
    expect(notify).not.toHaveBeenCalled();
    expect(localStorage.getItem(completed)).toBeNull();
    expect(result.current.isSaving).toBe(true);
    expect(result.current.isPopoverOpen).toBe(true);
    await waitFor(() => expect(result.current.highlights.map(i => i.highlightedText)).toContain('rain'));
    act(() => result.current.saveToDict());
    await act(async () => finish(saved));
    await waitFor(() => expect(result.current.isSaving).toBe(false));
    expect(post).toHaveBeenCalledTimes(1);
    expect(statuses()).toEqual(['attempt', 'success']);
    expect(track).toHaveBeenCalledWith(expect.objectContaining({ status: 'success' }));
    expect(notify).toHaveBeenCalledTimes(1);
    expect(result.current.items).toEqual([prior, saved]);
    expect(result.current.highlights).toEqual([other, saved]);
    expect(result.current.isPopoverOpen).toBe(false);
    expect(localStorage.getItem(completed)).toBe('true');
});

it('prevents two submissions within the same render', async () => {
    post.mockResolvedValue(saved);
    const { result } = setup();
    act(() => { result.current.saveToDict(); result.current.saveToDict(); });
    await waitFor(() => expect(statuses()).toEqual(['attempt', 'success']));
    expect(post).toHaveBeenCalledTimes(1);
});

it.each([403, 503, 0])('rolls back only pending changes and allows retry after failure %s', async status => {
    post.mockRejectedValueOnce(Object.assign(new Error('Unavailable'), { status })).mockResolvedValue(saved);
    const { result, notify } = setup();
    act(() => result.current.saveToDict());
    await waitFor(() => expect(track).toHaveBeenCalledWith(expect.objectContaining({ status: 'failed' })));
    expect(statuses()).toEqual(['attempt', 'failed']);
    expect(result.current.items).toEqual([prior]);
    expect(result.current.highlights).toEqual([other]);
    expect(result.current.showSubmitButton).toBe(true);
    expect(result.current.selectedText).toBe('rain');
    expect(localStorage.getItem(completed)).toBeNull();
    expect(notify).toHaveBeenCalledTimes(status === 403 ? 0 : 1);
    act(() => result.current.saveToDict());
    await waitFor(() => expect(result.current.items).toEqual([prior, saved]));
    expect(statuses()).toEqual(['attempt', 'failed', 'attempt', 'success']);
});

it('rolls back an unconfirmed save without sending personal content to analytics', async () => {
    post.mockResolvedValue({ id: 0 });
    const { result } = setup();
    act(() => result.current.saveToDict());
    await waitFor(() => expect(statuses()).toEqual(['attempt', 'failed']));
    expect(result.current.items).toEqual([prior]);
    expect(localStorage.getItem(completed)).toBeNull();
    expect(track.mock.calls.map(([event]) => Object.keys(event).sort())).toEqual([
        ['source', 'status'], ['source', 'status'],
    ]);
});

it.each([false, true])('keeps a guest draft until login confirmation (duplicate: %s)', async alreadyExists => {
    const { result, rerender, notify } = setup(true);
    act(() => result.current.saveToDict());
    await waitFor(() => expect(GuestLimitService.getPendingSaveWord()).toBeTruthy());
    expect(post).not.toHaveBeenCalled();
    expect(notify).not.toHaveBeenCalled();
    expect(track.mock.calls.map(([event]) => event.status)).toEqual(['guest_blocked']);
    expect(result.current.guide.onboardingStep).not.toBe('completed');
    expect(localStorage.getItem(completed)).toBeNull();
    expect(result.current.highlights).toEqual([other]);
    email.mockReturnValue('student');
    post.mockResolvedValue({ ...saved, alreadyExists });
    rerender({ loggedIn: true });
    await waitFor(() => expect(result.current.savedNotification).toBeTruthy());
    expect(post).toHaveBeenCalledTimes(1);
    expect(track.mock.calls.map(([event]) => event.status)).toEqual(
        alreadyExists ? ['guest_blocked', 'attempt'] : ['guest_blocked', 'attempt', 'success']
    );
    expect(GuestLimitService.getPendingSaveWord()).toBeNull();
    expect(localStorage.getItem(completed)).toBe('true');
});

it('does not count existing dictionary entries as new', async () => {
    post.mockResolvedValue({ ...saved, alreadyExists: true });
    const { result, notify } = setup();
    act(() => result.current.setItems([prior, saved]));
    act(() => result.current.saveToDict());
    await waitFor(() => expect(notify).toHaveBeenCalledWith(expect.stringMatching(/already/i)));
    expect(result.current.items).toEqual([prior, saved]);
    expect(statuses()).toEqual(['attempt']);
});

it('routes group submissions exclusively to the group mutation', async () => {
    const group = { mutate: jest.fn().mockResolvedValue(undefined), isPending: false };
    const { result } = setup(false, group);
    await act(async () => { result.current.saveToDict(); result.current.saveToDict(); });
    expect(group.mutate).toHaveBeenCalledTimes(1);
    expect(post).not.toHaveBeenCalled();
    expect(track).not.toHaveBeenCalled();
    expect(localStorage.getItem(completed)).toBeNull();
});

it('preserves concurrent list updates while removing only the rejected provisional row', async () => {
    let reject!: (error: Error) => void;
    post.mockReturnValueOnce(new Promise((_, fail) => { reject = fail; }));
    const { result } = setup();
    act(() => result.current.saveToDict());
    await waitFor(() => expect(post).toHaveBeenCalledTimes(1));
    act(() => result.current.setHighlights(items => [...items, prior]));
    await act(async () => reject(new Error('offline')));
    await waitFor(() => expect(result.current.isSaving).toBe(false));
    expect(result.current.highlights).toEqual([other, prior]);
    expect(result.current.items).toEqual([prior]);
});

it('retains the draft and leaves onboarding incomplete when automatic saving fails', async () => {
    const { result, rerender } = setup(true);
    act(() => result.current.saveToDict());
    await waitFor(() => expect(GuestLimitService.getPendingSaveWord()).toBeTruthy());
    email.mockReturnValue('student');
    post.mockRejectedValueOnce(new Error('offline'));
    rerender({ loggedIn: true });
    await waitFor(() => expect(track.mock.calls.map(([event]) => event.status)).toEqual(['guest_blocked', 'attempt', 'failed']));
    expect(GuestLimitService.getPendingSaveWord()?.highlightedText).toBe('rain');
    expect(localStorage.getItem(completed)).toBeNull();
    expect(result.current.savedNotification).toBeNull();
});

const originalVideo = 'https://www.youtube.com/watch?v=hsUkTQ1YTOQ';

it.each([0, 83950])('links the dictionary entry to the selected cue at %i ms after switching videos', async start => {
    sessionStorage.setItem('videoUrl', originalVideo);
    sessionStorage.setItem('videoCurrentTime', '95.2');
    const { result, rerender } = setup(true, undefined, start);
    jest.mocked(SubtitleService.getTranslationProd).mockResolvedValue({
        translation: 'дождь', definition: 'water falling from clouds', transcription: 'reɪn', imageUrl: '',
    });
    const range = Object.assign(document.createRange(), { getBoundingClientRect: () => ({ left: 200, right: 250, top: 400, bottom: 420, width: 50, height: 20 }) });
    await act(async () => result.current.processSelection('rain', range));
    expect(AnalyticsService.trackFirstLesson).toHaveBeenCalledWith('translation');
    sessionStorage.setItem('videoUrl', 'https://youtu.be/d9gkFenaKFs');
    rerender({ loggedIn: false });
    act(() => result.current.saveToDict());
    await waitFor(() => expect(GuestLimitService.getPendingSaveWord()).toBeTruthy());
    sessionStorage.setItem('videoUrl', 'https://youtu.be/d9gkFenaKFs');
    sessionStorage.setItem('videoCurrentTime', '200');
    email.mockReturnValue('student');
    post.mockResolvedValue(saved);
    rerender({ loggedIn: true });
    await waitFor(() => expect(result.current.savedNotification).toBeTruthy());
    const [entry] = post.mock.calls[0];
    const seconds = Math.floor(start / 1000);
    expect(entry.timestampSec).toBe(seconds);
    expect(entry.sourceUrl).toBe(originalVideo);
    expect(buildVideoJumpUrl(entry.resourceName, entry.sourceUrl, entry.timestampSec))
        .toBe('/videos?videoUrl=' + encodeURIComponent(originalVideo) + '&t=' + seconds);
});

it.each([
    [originalVideo, 83.9, originalVideo, 83],
    [originalVideo, undefined, originalVideo, undefined],
    [originalVideo, -1, originalVideo, undefined],
    ['https://www.googleapis.com/drive/v3/files/abc_123?alt=media&key=demo', 20, 'https://drive.google.com/uc?export=download&id=abc_123', 20],
    ['blob:https://app.local/file', 0, undefined, 0],
    ['file:///local/example.mp4', 21, undefined, 21],
    [undefined, undefined, undefined, undefined],
] as const)('restores legacy location %s at %s without borrowing active player values',
    async (videoUrl, timecode, expectedUrl, expectedTime) => {
        sessionStorage.setItem('videoUrl', 'https://youtu.be/d9gkFenaKFs');
        sessionStorage.setItem('videoCurrentTime', '100');
        GuestLimitService.setPendingSaveWord({ ...saved, translation: 'дождь', videoUrl, timecode });
        post.mockResolvedValue(saved);
        const { result } = setup();
        await waitFor(() => expect(result.current.savedNotification).toBeTruthy());
        const [entry] = post.mock.calls[0];
        expect(entry.sourceUrl).toBe(expectedUrl);
        expect(entry.timestampSec).toBe(expectedTime);
        if (!expectedUrl || expectedTime === undefined) {
            expect(buildVideoJumpUrl(entry.resourceName, entry.sourceUrl, entry.timestampSec)).toBeNull();
        }
    });

it('retains the exact cue after a failed login save and retries it when remounted', async () => {
    sessionStorage.setItem('videoUrl', 'blob:https://app.local/movie');
    const { result, rerender, unmount } = setup(true, undefined, 83000);
    act(() => result.current.saveToDict());
    await waitFor(() => expect(GuestLimitService.getPendingSaveWord()).toBeTruthy());
    expect(GuestLimitService.getPendingSaveWord()?.videoUrl).toBeUndefined();
    email.mockReturnValue('student');
    post.mockRejectedValueOnce(new Error('offline')).mockResolvedValue(saved);
    rerender({ loggedIn: true });
    await waitFor(() => expect(track).toHaveBeenCalledWith(expect.objectContaining({ status: 'failed' })));
    unmount();
    sessionStorage.clear();
    setup();
    await waitFor(() => expect(GuestLimitService.getPendingSaveWord()).toBeNull());
    expect(post).toHaveBeenCalledTimes(2);
    for (const [entry] of post.mock.calls) {
        expect(entry.timestampSec).toBe(83);
        expect(entry.sourceUrl).toBeUndefined();
    }
    expect(GuestLimitService.getPendingSaveWord()).toBeNull();
});

it('does not attach a previous video to a legacy draft from a book', async () => {
    GuestLimitService.setPendingSaveWord({
        ...saved, translation: 'дождь', videoUrl: originalVideo, timecode: 42, returnUrl: '/books/example',
    });
    post.mockResolvedValue(saved);
    const { result } = setup();
    await waitFor(() => expect(result.current.savedNotification).toBeTruthy());
    expect(post.mock.calls[0][0].sourceUrl).toBeUndefined();
    expect(post.mock.calls[0][0].timestampSec).toBeUndefined();
});

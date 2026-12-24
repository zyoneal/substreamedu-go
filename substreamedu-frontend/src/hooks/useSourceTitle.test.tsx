import { renderHook, waitFor } from '@testing-library/react';
import { YouTubeService } from '../services/YouTubeService';
import { useSourceTitle } from './useSourceTitle';

describe('useSourceTitle', () => {
    afterEach(() => jest.restoreAllMocks());

    it('shows the video title instead of its id', async () => {
        jest.spyOn(YouTubeService, 'getVideoInfo').mockResolvedValue({
            videoId: 'hsUkTQ1YTOQ', title: '4+ Hours of English', description: '', thumbnailUrl: '' });
        const { result, rerender } = renderHook(({ name }) => useSourceTitle(name),
            { initialProps: { name: 'yt:hsUkTQ1YTOQ' } });
        await waitFor(() => expect(result.current).toBe('4+ Hours of English'));

        rerender({ name: 'My notes' });
        expect(result.current).toBe('My notes');
    });

    it('asks again after a failed lookup', async () => {
        const lookup = jest.spyOn(YouTubeService, 'getVideoInfo')
            .mockRejectedValueOnce(new Error('500'))
            .mockResolvedValueOnce({ videoId: 'arj7oStGLkU', title: 'Procrastinator', description: '', thumbnailUrl: '' });
        const first = renderHook(() => useSourceTitle('yt:arj7oStGLkU'));
        await waitFor(() => expect(lookup).toHaveBeenCalledTimes(1));
        expect(first.result.current).toBe('yt:arj7oStGLkU');
        first.unmount();
        await Promise.resolve();

        const second = renderHook(() => useSourceTitle('yt:arj7oStGLkU'));
        await waitFor(() => expect(second.result.current).toBe('Procrastinator'));
    });
});

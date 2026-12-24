import { renderHook, waitFor } from '@testing-library/react';
import { useClipSource } from './useClipSource';
import { axiosService } from '../../../services/AxiosService';

jest.mock('../../../services/AxiosService', () => ({ axiosService: { get: jest.fn() } }));

it('loads the clip with the signed-in client and releases it on unmount', async () => {
    const blob = new Blob(['clip']);
    (axiosService.get as jest.Mock).mockResolvedValueOnce({ data: blob });
    URL.createObjectURL = jest.fn(() => 'blob:clip');
    URL.revokeObjectURL = jest.fn();

    const { result, unmount } = renderHook(() => useClipSource('/api/youtube/clip/abc'));
    await waitFor(() => expect(result.current.source).toBe('blob:clip'));
    expect(axiosService.get).toHaveBeenCalledWith('/api/youtube/clip/abc', expect.objectContaining({ responseType: 'blob' }));

    unmount();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:clip');
});

it('reports a clip that cannot be loaded', async () => {
    (axiosService.get as jest.Mock).mockRejectedValueOnce(new Error('401'));
    const { result } = renderHook(() => useClipSource('/api/youtube/clip/abc'));
    await waitFor(() => expect(result.current).toEqual({ source: null, failed: true }));
});

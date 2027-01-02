import { axiosService } from './AxiosService';
import { FreeLyricsService } from './FreeLyricsService';

jest.mock('./AxiosService', () => ({ axiosService: { get: jest.fn() } }));

const get = axiosService.get as jest.Mock;
const refused = (status: number) => Object.assign(new Error(String(status)), { response: { status } });

beforeEach(() => {
    get.mockReset();
    jest.spyOn(FreeLyricsService as unknown as { sleep: () => Promise<void> }, 'sleep').mockResolvedValue(undefined);
});

it('sends the words of the visitor with the song', async () => {
    get.mockResolvedValue({ data: { lyrics: 'words', source: 'lrclib', synced: [{ duration: 200, lines: [{ at: 1, text: 'words' }] }] } });
    await expect(FreeLyricsService.getLyrics('Adele', 'Hello', 'adel hello')).resolves.toEqual({ text: 'words', source: 'lrclib', synced: [{ duration: 200, lines: [{ at: 1, text: 'words' }] }] });
    expect(get.mock.calls[0][1].params).toEqual({ artist: 'Adele', title: 'Hello', query: 'adel hello' });
});

it('tells a song without lyrics from a source that does not answer', async () => {
    get.mockRejectedValue(refused(404));
    await expect(FreeLyricsService.getLyrics('Adele', 'Hello')).resolves.toBeNull();
    expect(get).toHaveBeenCalledTimes(1);

    get.mockReset().mockRejectedValue(refused(503));
    await expect(FreeLyricsService.getLyrics('Adele', 'Hello')).rejects.toThrow('503');
    expect(get).toHaveBeenCalledTimes(2);
});

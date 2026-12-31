import { axiosService } from './AxiosService';
import { YouTubeMusicService } from './YouTubeMusicService';

jest.mock('./AxiosService', () => ({ axiosService: { get: jest.fn() } }));

it('shows quotes and ampersands in song titles instead of HTML codes', async () => {
    localStorage.clear();
    (axiosService.get as jest.Mock).mockResolvedValue({
        data: [{ id: 'a', title: 'Simon &amp; Garfunkel - &quot;Mrs. Robinson&quot; (Official Audio)', thumbnailUrl: '' }],
    });
    const [song] = await YouTubeMusicService.searchMusic('robinson');
    expect(song).toMatchObject({ artist: 'Simon & Garfunkel', title: '"Mrs. Robinson"' });
});

it('takes the artist from the channel when the title names only the song', async () => {
    localStorage.clear();
    (axiosService.get as jest.Mock).mockResolvedValue({
        data: [
            { id: 'a', title: 'Yesterday - Remastered 2009', channelTitle: 'The Beatles - Topic', thumbnailUrl: '' },
            { id: 'b', title: 'Between The Bars', channelTitle: 'some fan', thumbnailUrl: '' },
        ],
    });
    const songs = await YouTubeMusicService.searchMusic('songs');
    expect(songs[0]).toMatchObject({ artist: 'The Beatles', title: 'Yesterday - Remastered 2009' });
    expect(songs[1]).toMatchObject({ artist: 'Unknown Artist', title: 'Between The Bars' });
});

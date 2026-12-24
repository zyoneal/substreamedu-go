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

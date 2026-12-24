import { AuthService } from './AuthService';
import { axiosService } from './AxiosService';

jest.mock('./AxiosService', () => ({ axiosService: { post: jest.fn() } }));

const post = axiosService.post as jest.Mock;

describe('AuthService.logout', () => {
    beforeEach(() => {
        post.mockReset();
        localStorage.clear();
    });

    it('clears the browser at once and revokes the token on the server', async () => {
        localStorage.setItem('jwt', 'token-1');
        post.mockResolvedValueOnce({ status: 200 });

        const done = AuthService.logout();
        expect(AuthService.getToken()).toBeNull();
        await done;

        expect(post).toHaveBeenCalledWith('/api/auth/logout', {}, expect.objectContaining({
            headers: { Authorization: 'Bearer token-1' },
        }));
    });

    it('still signs out locally when the server is unreachable', async () => {
        localStorage.setItem('jwt', 'token-1');
        post.mockRejectedValueOnce(new Error('offline'));
        const log = jest.spyOn(console, 'error').mockImplementation(() => undefined);

        await expect(AuthService.logout()).resolves.toBeUndefined();
        expect(AuthService.getToken()).toBeNull();
        log.mockRestore();
    });

    it('does not call the server without a session', async () => {
        await AuthService.logout();
        expect(post).not.toHaveBeenCalled();
    });
});

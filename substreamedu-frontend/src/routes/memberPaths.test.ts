import { existsSync, readFileSync, readdirSync } from 'fs';
import { join } from 'path';
import { isMemberPath } from './memberPaths';

describe('isMemberPath', () => {
    it.each(['/dashboard', '/groups', '/groups/42', '/profile', '/lessons', '/teacher', '/telegramBot', '/admin'])(
        'asks a guest to sign in for %s', path => expect(isMemberPath(path)).toBe(true));

    it.each(['/', '/videos', '/books/1', '/lesson/token', '/subtitles', '/dictionary', '/learning', '/review-demo', '/dictionary-demo', '/demo', '/no-such-page', '/groupsy'])(
        'lets a guest open %s', path => expect(isMemberPath(path)).toBe(false));
});

describe('static folders', () => {
    const root = join(__dirname, '../../..');

    it.each(['Caddyfile', 'Caddyfile.local'])('%s serves the app where a folder shares a route name', file => {
        const folders = readdirSync(join(root, 'substreamedu-frontend/public'), { withFileTypes: true })
            .filter(entry => entry.isDirectory() && !existsSync(join(root, 'substreamedu-frontend/public', entry.name, 'index.html')));
        expect(folders.map(entry => entry.name)).toContain('subtitles');
        expect(readFileSync(join(root, file), 'utf8')).not.toMatch(/try_files[^\n]*\{path\}\//);
    });
});

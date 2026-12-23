import { resolveScene } from './sceneReplay';

it.each([
    { resourceName: 'yt:A1b2c3d4EFG' },
    { sourceUrl: 'https://www.youtube.com/watch?list=abc&v=A1b2c3d4EFG' },
    { sourceUrl: 'https://youtu.be/A1b2c3d4EFG?t=2' },
    { sourceUrl: 'https://youtube.com/shorts/A1b2c3d4EFG' },
])('uses the saved second for %o', source => {
    expect(resolveScene({ ...source, timestampSec: 31.8 })).toEqual({ start: 31, videoId: 'A1b2c3d4EFG' });
});

it.each([
    { sourceUrl: 'blob:local', timestampSec: 0 },
    { sourceUrl: 'https://youtube.com/watch?v=invalid', timestampSec: 0 },
    { resourceName: 'yt:A1b2c3d4EFG', timestampSec: -1 },
    { sourceUrl: 'https://example.org/video.mp4' },
    { sourceUrl: 'https://example.org/video.mp4', timestampSec: NaN },
])('keeps text only for %o', source => {
    expect(resolveScene(source)).toBeNull();
});

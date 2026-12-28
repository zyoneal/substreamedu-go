import { CURATED_VIDEOS } from '../../../constants/curatedVideos';
import { clock, hallScreens, posterSize, subtitleSize } from './hall.logic';

const video = (id: string, more = {}) => ({ id, name: `Video ${id}`, date: 'x', videoUrl: `https://youtu.be/${id.repeat(11)}`, ...more });

describe('hallScreens', () => {
  it('starts with our own videos when nothing was watched', () => {
    expect(hallScreens([], '').map(({ id }) => id)).toEqual(CURATED_VIDEOS.map(({ id }) => id));
  });

  it('puts the pasted link before the history and the history before our videos', () => {
    const kinds = hallScreens([video('a'), video('b')], 'https://youtu.be/ccccccccccc').map(({ kind }) => kind);
    expect(kinds).toEqual(['link', 'recent', 'recent', 'pick', 'pick', 'pick', 'pick']);
  });

  it('does not show one video twice', () => {
    const screens = hallScreens([video('a', { currentTime: 90 })], 'https://www.youtube.com/watch?v=aaaaaaaaaaa');
    expect(screens).toHaveLength(5);
    expect(screens[0]).toMatchObject({ kind: 'link', title: 'Video a', startTime: 90 });
  });

  it.each([['t=72', 72], ['t=1h2m3s', 3723], ['start=65', 65], ['t=0s', 0], ['t=-1', 33], ['t=bad', 33]])(
    'picks a specific moment from the link when valid (%s)', (query, seconds) => {
      const [front] = hallScreens([video('a', { currentTime: 33 })], 'https://youtu.be/aaaaaaaaaaa?' + query);
      expect(front.startTime).toBe(seconds);
    },
  );

  it('ignores a link that is not finished', () => {
    expect(hallScreens([], 'https://youtu.be/ccc')).toHaveLength(4);
  });

  it('does not show a technical name and asks for the real one again', () => {
    expect(hallScreens([video('a', { name: 'YouTube (aaaaaaaaaaa)' })], '')[0].title).toBe('');
  });

  it('starts from the beginning when only the first seconds were seen', () => {
    expect(hallScreens([video('a', { currentTime: 3 })], '')[0].startTime).toBeUndefined();
  });

  it('knows the place in our own video, also by another link to it', () => {
    const places = { phrasalVerbs: 90, bbc: 3 };
    expect(hallScreens([], '', places).map(({ startTime }) => startTime)).toEqual([undefined, 90, undefined, undefined]);
    expect(hallScreens([], 'https://youtu.be/d9gkFenaKFs', places)[0]).toMatchObject({ kind: 'link', startTime: 90 });
  });

  it('keeps the known picture when the link has no video id', () => {
    expect(hallScreens([video('a', { videoUrl: 'https://example.com/v', thumbnailUrl: 'https://example.com/p.jpg' })], '')[0].pictures)
      .toEqual(['https://example.com/p.jpg']);
  });
});

it('shows time as on a player', () => {
  expect([0, 65, 754.8, 3725].map(clock)).toEqual(['0:00', '1:05', '12:34', '1:02:05']);
});

it('makes long texts smaller', () => {
  expect(subtitleSize('What?').size).toBeGreaterThan(subtitleSize('Do you see how this works?').size);
  expect(subtitleSize('a'.repeat(60)).rows).toBe(2);
  expect(posterSize('Inception')).toBeGreaterThan(posterSize('Conan O’Brien Needs a Friend: Interview with Tom Hanks'));
  expect(posterSize('')).toBeGreaterThan(0);
});

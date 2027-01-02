import { foundSet, heightsOf, LEVELS, levelSet, liftAt, lineAt, versionFor, videoIdOf, wordBounds } from './songs.logic';

describe('heights of the keys', () => {
  it('gives a longer name a higher key', () => {
    const set = levelSet('B2');
    const heights = heightsOf(set);
    const of = (title: string) => heights[set.keys.findIndex(key => key.title === title)];
    expect(of('My Songs Know What You Did in the Dark')).toBe(1);
    expect(of('Stan')).toBeLessThan(of('Boulevard of Broken Dreams'));
    expect(Math.min(...heights)).toBe(0);
  });

  it('goes down from the best match among found songs', () => {
    const song = (id: string) => ({ id, title: id, artist: 'x' });
    const heights = heightsOf(foundSet('s', [song('long name'), song('b'), song('c')]));
    expect(heights[0]).toBeGreaterThan(heights[1]);
    expect(heights[1]).toBeGreaterThan(heights[2]);
    expect(heightsOf(foundSet('s', [song('a')]))).toEqual([1]);
  });
});

it('has different keys on every level', () => {
  LEVELS.forEach(level => {
    const ids = levelSet(level).keys.map(({ id }) => id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

it('lifts the key under the hand most', () => {
  expect(liftAt(4, 4)).toBe(1);
  expect(liftAt(5, 4)).toBeLessThan(1);
  expect(liftAt(12, 4)).toBeLessThan(0.01);
});

it('reads the video id from any YouTube link', () => {
  expect(['https://www.youtube.com/watch?v=YQHsXMglC9A&t=1', 'https://youtu.be/YQHsXMglC9A?si=1', 'https://www.youtube.com/embed/YQHsXMglC9A'].map(videoIdOf))
    .toEqual(Array(3).fill('YQHsXMglC9A'));
  expect(videoIdOf(undefined)).toBeNull();
});

it('finds the word around a letter', () => {
  expect(wordBounds("don't stop", 2)).toEqual([0, 5]);
  expect(wordBounds("don't stop", 6)).toEqual([6, 10]);
  expect(wordBounds('one  two', 4)).toBeNull();
});

describe('timed lyrics', () => {
  const version = (duration: number) => ({ duration, lines: [] });

  it('are taken only from a recording as long as the video', () => {
    const versions = [version(200), version(204), version(203)];
    expect(versionFor(versions, 203.4)).toBe(versions[2]);
    expect(versionFor(versions, 198)).toBe(versions[0]);
    expect(versionFor(versions, 197.9)).toBeNull();
    expect(versionFor([], 200)).toBeNull();
  });

  it('give the line that is sung', () => {
    const lines = [{ at: 5, text: 'a' }, { at: 8, text: '' }, { at: 8, text: 'b' }];
    expect(lineAt(lines, 4)).toBe(-1);
    expect(lineAt(lines, 5)).toBe(0);
    expect(lineAt(lines, 8)).toBe(2);
    expect(lineAt(lines, 900)).toBe(2);
    expect(lineAt([], 1)).toBe(-1);
  });
});

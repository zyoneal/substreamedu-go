import { distanceFor, eyeOf, Look, rayThrough, viewMatrix } from './camera';
import { cityRadius, CityWord, countLevels, findWords, hitBuilding, levelOf, planCity, toCityWords, WordLevel } from './plan';

const word = (id: number, level: WordLevel, text = 'word ' + id, meaning = 'meaning ' + id): CityWord =>
  ({ id, word: text, meaning, level, step: level === 'mastered' ? 5 : level === 'learning' ? 2 : 0 });

describe('levels', () => {
  it('follows the repetitions', () => {
    expect(levelOf({ status: 'new', repetitionLevel: 0 })).toBe('new');
    expect(levelOf({ status: 'learning', repetitionLevel: 6 })).toBe('learning');
    expect(levelOf({ status: 'learning' })).toBe('learning');
    expect(levelOf({ status: 'review', repetitionLevel: 4 })).toBe('learning');
    expect(levelOf({ status: 'review', repetitionLevel: 5 })).toBe('mastered');
    expect(levelOf({ totalReviews: 1 })).toBe('learning');
    expect(levelOf({})).toBe('new');
  });

  it('takes the definition when there is no translation', () => {
    const words = toCityWords([{ id: 1, highlightedText: ' oak ', translatedText: ' ', definition: 'a tree' }, { id: 2, highlightedText: null }]);
    expect(words.map(({ word: text, meaning }) => [text, meaning])).toEqual([['oak', 'a tree'], ['', '']]);
    expect(countLevels(words)).toEqual({ mastered: 0, learning: 0, new: 2 });
  });
});

describe('city', () => {
  const words = Array.from({ length: 300 }, (_, i) => word(i, i % 3 === 0 ? 'mastered' : i % 3 === 1 ? 'learning' : 'new'));
  const city = planCity(words);

  it('gives every word its own plot, the best known ones in the centre', () => {
    expect(city).toHaveLength(300);
    expect(new Set(city.map(({ x, z }) => `${x.toFixed(2)} ${z.toFixed(2)}`)).size).toBe(300);
    const levels = city.map(({ word: { level } }) => level);
    expect(levels.lastIndexOf('mastered')).toBeLessThan(levels.indexOf('learning'));
    expect(levels.lastIndexOf('learning')).toBeLessThan(levels.indexOf('new'));
    expect(city[0].far).toBeLessThan(city[299].far);
  });

  it('builds higher for better known words', () => {
    const tall = (level: WordLevel) => city.filter(item => item.word.level === level).map(({ height }) => height);
    expect(Math.min(...tall('mastered'))).toBeGreaterThan(Math.max(...tall('learning')));
    expect(Math.min(...tall('learning'))).toBeGreaterThan(Math.max(...tall('new')));
  });

  it('works for one word and for a very big dictionary', () => {
    expect(cityRadius(planCity([word(1, 'new')]))).toBeGreaterThan(3);
    const big = planCity(Array.from({ length: 9032 }, (_, i) => word(i, i < 700 ? 'learning' : 'new')));
    expect(big.every(({ x, z }) => Number.isFinite(x + z))).toBe(true);
    expect(cityRadius(big)).toBe(16);
  });
});

describe('search', () => {
  const words = [word(1, 'new', 'on the fence', 'undecided'), word(2, 'new', 'offence', 'crime'), word(3, 'new', 'fence', 'barrier'), word(4, 'new', 'wall', 'a fence of stone')];
  it('puts the exact word first and looks into the meanings too', () => {
    expect(findWords(words, ' Fence ').map(({ id }) => id)).toEqual([3, 1, 4, 2]);
    expect(findWords(words, 'undec').map(({ id }) => id)).toEqual([1]);
    expect(findWords(words, ' ')).toEqual([]);
  });
});

describe('camera', () => {
  const look: Look = { yaw: 0.6, tilt: 0.5, distance: distanceFor(8, 0.8), focus: [1, 0.5, -2], shift: [0.3, -0.1], aspect: 1.6 };
  const project = ([x, y, z]: readonly number[]) => {
    const m = viewMatrix(look);
    const [a, b, , w] = [0, 1, 2, 3].map(row => m[row] * x + m[4 + row] * y + m[8 + row] * z + m[12 + row]);
    return [a / w, b / w];
  };

  it('puts the focus where the layout has the place for it', () => {
    const [x, y] = project(look.focus);
    expect(x).toBeCloseTo(0.3, 5);
    expect(y).toBeCloseTo(-0.1, 5);
  });

  it('finds the building under the pointer', () => {
    const city = planCity(Array.from({ length: 40 }, (_, i) => word(i, i ? 'new' : 'mastered')));
    const { x, z, height } = city[0];
    const [px, py] = project([x, height, z]);
    expect(hitBuilding(city, eyeOf(look), rayThrough(look, px, py - 0.02))).toBe(0);
    expect(hitBuilding(city, eyeOf(look), rayThrough(look, px, py + 0.4))).toBe(-1);
    // A sunken building does not catch the pointer above its roof.
    expect(hitBuilding(city, eyeOf(look), rayThrough(look, px, py - 0.02), () => 0.05)).not.toBe(0);
  });
});

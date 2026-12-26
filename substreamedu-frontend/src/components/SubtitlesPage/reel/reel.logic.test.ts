import { END_SHAPE, sidesOf } from './reel.logic';

describe('the drum of files', () => {
  it('shows four files before the chosen one and five after it', () => {
    const files = Array.from({ length: 30 }, (_, at) => at);
    expect(sidesOf(files, 12)).toEqual([10, 11, 12, 13, 14, 15, 16, 17, 8, 9]);
  });

  it('leaves sides blank where the list ends', () => {
    expect(sidesOf(['a', 'b', 'c'], 0)).toEqual([0, 1, 2, null, null, null, null, null, null, null]);
    expect(sidesOf([], 0).every(side => side === null)).toBe(true);
  });

  it('has an end with ten corners', () => {
    expect(END_SHAPE.match(/%,|%\)/g)).toHaveLength(10);
  });
});

import { barTexts, letterSize, shuffled, visibleRows, wallSize } from './wall.logic';

describe('wall', () => {
  it('draws only the rows around the window', () => {
    expect(visibleRows(0, 700, 100, 5000)).toEqual([0, 11]);
    expect(visibleRows(100000, 700, 100, 5000)).toEqual([996, 1011]);
    expect(visibleRows(490000, 1200, 100, 4905)).toEqual([4896, 4905]);
    expect(visibleRows(-300, 700, 100, 3)).toEqual([0, 3]);
    expect(visibleRows(900, 700, 100, 0)).toEqual([0, 0]);
  });

  it('leaves a single bar enough room to roll in every window', () => {
    [[320, 480], [390, 844], [1440, 744], [3840, 2160]].forEach(([width, height]) => {
      const { bar, pitch } = wallSize(width, height);
      expect(bar).toBeGreaterThanOrEqual(52);
      expect(bar).toBeLessThanOrEqual(112);
      // Half a diagonal of the rolling bar and half of the still one next to it.
      expect(pitch).toBeGreaterThanOrEqual(Math.floor(bar * (Math.SQRT1_2 + 0.5)));
    });
  });

  it('writes the whole phrase and only the first meaning', () => {
    expect(barTexts('well, well', 'так-так, ну й ну', '', 'uk')).toEqual({ front: 'WELL, WELL', side: 'ТАК-ТАК' });
    expect(barTexts('cozy', '', 'warm and comfortable', 'en').side).toBe('WARM AND COMFORTABLE');
    expect(barTexts('cozy', '...', '', 'en').side).toBe('...');
    expect(barTexts('cozy', '', '', 'en').side).toBe('—');
  });

  it('makes the letters of a long text smaller and then breaks it in two rows', () => {
    expect(letterSize('cozy', 80, 800)).toEqual({ size: 0.86, rows: 1 });
    const longer = letterSize('x'.repeat(30), 80, 800);
    expect(longer.rows).toBe(1);
    expect(longer.size).toBeLessThan(0.86);
    expect(letterSize('x'.repeat(90), 80, 800).rows).toBe(2);
  });

  it('shuffles without losing words', () => {
    const items = [1, 2, 3, 4, 5];
    expect(shuffled(items, () => 0)).toEqual([2, 3, 4, 5, 1]);
    expect(shuffled(items).sort()).toEqual(items);
    expect(items).toEqual([1, 2, 3, 4, 5]);
  });
});

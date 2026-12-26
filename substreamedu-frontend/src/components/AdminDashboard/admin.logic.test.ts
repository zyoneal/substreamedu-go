import { crowdOfShare, pagesAround, percent } from './admin.logic';

describe('admin numbers', () => {
  it('shows a share of the visitors as figures', () => {
    expect(crowdOfShare(100, 100).people).toHaveLength(10);
    expect(crowdOfShare(26, 100).people).toHaveLength(3);
    expect(crowdOfShare(1, 1000).people).toHaveLength(1);
    expect(crowdOfShare(0, 100).people).toHaveLength(0);
    expect(crowdOfShare(5, 0).people).toHaveLength(0);
    // Old events can leave more players than visitors.
    expect(crowdOfShare(150, 100).people).toHaveLength(10);
  });

  it('has no percent of nothing', () => {
    expect(percent(1, 4)).toBe(25);
    expect(percent(0, 0)).toBeNull();
  });

  it('offers the first, the last and the nearest pages', () => {
    expect(pagesAround(0, 1)).toEqual([0]);
    expect(pagesAround(0, 3)).toEqual([0, 1, 2]);
    expect(pagesAround(5, 12)).toEqual([0, null, 4, 5, 6, null, 11]);
    expect(pagesAround(11, 12)).toEqual([0, null, 10, 11]);
  });
});

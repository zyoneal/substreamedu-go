import { saveRecentPosition } from './useRecentVideos';

describe('the place in our own videos', () => {
  const places = () => JSON.parse(localStorage.getItem('pickPlaces') || '{}');
  beforeEach(() => localStorage.clear());

  it('is kept for each video apart from the history', () => {
    saveRecentPosition('https://www.youtube.com/watch?v=hsUkTQ1YTOQ', 754.8, 3600);
    saveRecentPosition('https://youtu.be/b5DOQ7iOzO4', 60, 3600);
    expect(places()).toEqual({ comprehensible: 754, bbc: 60 });
    expect(localStorage.getItem('recentVideos')).toBeNull();
  });

  it('returns to the beginning at the end', () => {
    saveRecentPosition('https://youtu.be/b5DOQ7iOzO4', 3599.5, 3600);
    expect(places()).toEqual({ bbc: 0 });
  });

  it('is not kept for a demo or for any other video', () => {
    saveRecentPosition('https://youtu.be/b5DOQ7iOzO4', 60, 3600, true);
    saveRecentPosition('https://youtu.be/aaaaaaaaaaa', 60, 3600);
    expect(places()).toEqual({});
  });

  it('survives a broken store', () => {
    localStorage.setItem('pickPlaces', '{');
    saveRecentPosition('https://youtu.be/b5DOQ7iOzO4', 60, 3600);
    expect(places()).toEqual({ bbc: 60 });
  });
});

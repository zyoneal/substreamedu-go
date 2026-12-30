import { createTimeline, phraseSize, roomFrame } from './room.logic';

describe('the room of the player', () => {
  it.each([[1440, 744], [1440, 900], [1280, 720], [1920, 1080]])('leaves the tools beside the screen at %ix%i', (width, height) => {
    expect(roomFrame(width, height).wide).toBe(true);
  });

  it.each([[768, 806], [500, 707], [390, 844], [1024, 768]])('puts the tools under the screen at %ix%i', (width, height) => {
    expect(roomFrame(width, height).wide).toBe(false);
  });

  it.each([[568, 320], [667, 375], [844, 390]])('shares a row with the controls at %ix%i', (width, height) => {
    const frame = roomFrame(width, height);
    expect(frame.landscape).toBe(true);
    expect(frame.horizontal).toBeGreaterThanOrEqual(width / 2);
    expect(frame.bar + 44 + 52 + 12 + frame.vertical).toBeLessThanOrEqual(height);
  });

  it('writes a short phrase large and a long one so that it fits', () => {
    const long = 'I am still on the fence about moving to Berlin, but honestly the more I think about it, the more it makes sense. '.repeat(3);
    expect(phraseSize('Take your time.', 700, 70)).toBe(32);
    expect(phraseSize(long, 700, 70)).toBeLessThan(20);
    expect(phraseSize('- Really?\n- Not really.', 700, 70)).toBeLessThan(32);
    expect(phraseSize(long.repeat(9), 200, 70)).toBe(14);
  });

  it('marks a phrase with saved words once, where it sounds first', () => {
    const cues = [
      { text: 'First, <i>just</i> listen.', startTimeMs: 0 },
      { text: "I'm on\nthe fence.", startTimeMs: 25000 },
      { text: 'Not saved', startTimeMs: 40000 },
      { text: "I'm on the fence.", startTimeMs: 50000 },
      { text: 'He was on the way, then', startTimeMs: 60000 },
    ];
    const fence = { highlightedText: 'on the fence', context: "I'm on the fence." };
    const first = { highlightedText: 'First', context: 'First, just listen.' };
    expect(createTimeline(cues)([fence, { ...fence, highlightedText: 'fence' }, first], 100)).toEqual([0, 25]);
    expect(createTimeline(cues)([first], 0)).toEqual([]);
    expect(createTimeline(null)([first], 100)).toEqual([]);
  });

  it('locates a saved verb in its original tense', () => {
    const timeline = createTimeline([{ text: 'She went home.', startTimeMs: 5000 }]);
    expect(timeline([{ highlightedText: 'go', context: 'She went home.' }], 10)).toEqual([50]);
  });

  it('reuses earlier timeline matches on save, rollback and duration changes', () => {
    const timeline = createTimeline([
      { text: 'First words', startTimeMs: 5000 },
      { text: 'Last sentence', startTimeMs: 8000 },
    ]);
    const first = { highlightedText: 'words', get context() { return 'First words'; } };
    const read = jest.spyOn(first, 'context', 'get');
    const added = { highlightedText: 'last', context: 'Last sentence' };
    expect(timeline([first], 10)).toEqual([50]);
    expect(timeline([first, added], 10)).toEqual([50, 80]);
    expect(timeline([first], 20)).toEqual([25]);
    expect(read).toHaveBeenCalledTimes(1);
  });

  it('finds the phrase of a sentence that is longer or shorter than its cue', () => {
    const cues = [
      { text: 'Did you see the way he', startTimeMs: 10000 },
      { text: 'figured it out? I did not.', startTimeMs: 20000 },
    ];
    expect(createTimeline(cues)([{ highlightedText: 'figured it out', context: 'Did you see the way he figured it out?' }], 100)).toEqual([20]);
    expect(createTimeline(cues)([{ highlightedText: 'did not', context: 'I did not.' }], 100)).toEqual([20]);
    expect(createTimeline(cues)([{ highlightedText: 'way', context: 'By the way, dinner is ready' }], 100)).toEqual([]);
    expect(createTimeline(cues)([{ highlightedText: 'way', context: '' }, { highlightedText: '', context: 'I did not.' }], 100)).toEqual([]);
  });
});

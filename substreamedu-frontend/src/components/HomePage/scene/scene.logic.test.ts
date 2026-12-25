import { createDemo, CYCLE, grabPhrase, MORPH, READ, releasePhrase, selectPhrase, stepDemo, SWEEP } from './demo.logic';
import { MEANINGS, meaningsFor, PHRASES } from './phrases';
import { Chapter, chapterAt, chapterOpacity, followScroll, frameAt, memoryAt, memorySlot, World, WorldName } from './timeline.logic';
import { getLocaleMessages, HomeLocale } from '../../../locales/homeTranslations';

const run = (demo: ReturnType<typeof createDemo>, seconds: number) => {
  let moved = 0;
  for (let t = 0; t < seconds; t += 0.02) if (stepDemo(demo, 0.02, PHRASES.length)) moved += 1;
  return moved;
};

describe('phrase demo', () => {
  it('selects the phrase by itself, turns to the meaning and moves on', () => {
    const demo = createDemo(false);
    expect(demo.selection).toBe(0);
    run(demo, READ + SWEEP + 0.1);
    expect(demo.selection).toBe(1);
    expect(demo.angle).toBe(1);
    expect(run(demo, CYCLE - MORPH)).toBe(1);
    expect(demo.index).toBe(1);
  });

  it('does not move while paused, but still finishes a phrase the visitor picked', () => {
    const demo = createDemo(true);
    run(demo, 20);
    expect(demo.index).toBe(0);
    expect(demo.selection).toBe(0);
    selectPhrase(demo, 2);
    run(demo, 20);
    expect(demo.index).toBe(2);
    expect(demo.morph).toBe(1);
  });

  it('follows the visitor, then finishes or returns when they let go', () => {
    const demo = createDemo(true);
    grabPhrase(demo);
    demo.goal = 0.4;
    run(demo, 2);
    expect(demo.selection).toBeCloseTo(0.4);
    releasePhrase(demo, true);
    run(demo, 2);
    expect(demo.selection).toBe(1);
    expect(demo.manual).toBeNull();
    grabPhrase(demo);
    releasePhrase(demo, false);
    run(demo, 2);
    expect(demo.selection).toBe(0);
  });

  it('keeps a finished selection while the visitor still holds the phrase', () => {
    const demo = createDemo(false);
    grabPhrase(demo);
    demo.goal = 1;
    run(demo, 20);
    expect(demo.index).toBe(0);
    expect(demo.selection).toBe(1);
  });
});

describe('phrases', () => {
  it('has a two-line meaning for every phrase in every interface language', () => {
    expect(Object.keys(MEANINGS).sort()).toEqual(['de', 'en', 'es', 'pl', 'pt', 'ru', 'tr', 'uk']);
    Object.keys(MEANINGS).forEach(locale => {
      expect(getLocaleMessages(locale as HomeLocale)['homePage.scene.day']).toContain('{day}');
      expect(MEANINGS[locale]).toHaveLength(PHRASES.length);
      MEANINGS[locale].forEach(({ text, lines }) => {
        expect(lines.every(line => line.trim().length > 1)).toBe(true);
        const letters = (value: string) => value.toLocaleLowerCase(locale).replace(/[\s!¡\-]/g, '');
        expect(letters(text)).toContain(letters(lines[1]));
      });
    });
    expect(meaningsFor('uk-UA')).toBe(MEANINGS.uk);
    expect(meaningsFor('ja')).toBe(MEANINGS.en);
  });
});

describe('scroll timeline', () => {
  const world: World = [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]];
  const worlds: Record<WorldName, World> = { film: world, video: world, book: world, song: world, memory: world, city: world };
  const chapters: Chapter[] = [
    { kind: 'hero', top: 0, height: 300 }, { kind: 'memory', top: 300, height: 1700 }, { kind: 'city', top: 2000, height: 1300 },
  ];
  const at = (scroll: number, demo = createDemo(true)) =>
    frameAt(scroll, chapters, { width: 1440, height: 1000 }, { x: 0.6, y: 0, zoom: 0.6 }, { x: 0.2, y: 0, zoom: 0.62 }, demo, worlds, ['film', 'video', 'book', 'song']);

  it('faces the visitor exactly when one language is on show', () => {
    const demo = createDemo(true);
    expect(at(0, demo).between).toBe(0);
    Object.assign(demo, { selection: 0.5, angle: 0.5 });
    expect(at(0, demo).between).toBeCloseTo(1);
    Object.assign(demo, { selection: 1, angle: 1 });
    expect(at(0, demo).between).toBeCloseTo(0);
  });

  it('has no jumps between chapters', () => {
    [300, 2000].forEach(edge => {
      const before = at(edge - 0.01);
      const after = at(edge + 0.01);
      expect(after.zoom).toBeCloseTo(before.zoom, 1);
      expect(after.offset[0]).toBeCloseTo(before.offset[0], 1);
      expect(after.erosion).toBeCloseTo(before.erosion, 1);
    });
  });

  it('crumbles the phrase once, restores it at the review and keeps it whole', () => {
    const steps = Array.from({ length: 201 }, (_, i) => memoryAt(i / 200));
    const turns = steps.filter((step, i) => i > 1 &&
      (step.erosion - steps[i - 1].erosion) * (steps[i - 1].erosion - steps[i - 2].erosion) < 0).length;
    expect(Math.max(...steps.map(step => step.erosion))).toBeGreaterThan(0.6);
    expect(turns).toBeLessThanOrEqual(1);
    expect(memoryAt(0.1)).toEqual({ day: 1, erosion: 0, review: 0 });
    expect(memoryAt(0.55)).toMatchObject({ day: 5, review: 1 });
    expect(memoryAt(0.75).erosion).toBe(0);
    expect(memoryAt(0.95)).toEqual({ day: 38, erosion: 0, review: 0 });
    const days = steps.map(step => step.day);
    expect(days.slice().sort((a, b) => a - b)).toEqual(days);
  });

  it('shows the first screen text at the top of the page', () => {
    expect(chapterOpacity('hero', 0)).toBe(1);
  });

  it('hides every text before its chapter scrolls away and leaves no long empty stretch', () => {
    const textAt = (scroll: number) => {
      const { kind, top, height } = chapters[chapterAt(scroll, chapters)];
      return chapterOpacity(kind, (scroll - top) / height);
    };
    expect(textAt(299)).toBe(0);
    expect(textAt(1999)).toBe(0);
    let empty = 0;
    let longest = 0;
    for (let scroll = 0; scroll <= 3300; scroll += 10) {
      empty = textAt(scroll) < 0.1 ? empty + 10 : 0;
      longest = Math.max(longest, empty);
    }
    expect(longest).toBeLessThan(500); // Half a screen.
    expect(textAt(2600)).toBe(1); // The last text stays readable for most of its chapter.
    expect(textAt(5000)).toBe(1);
  });

  it('keeps the memory sculpture clear of both captions', () => {
    [[320, 568], [390, 700], [500, 707], [740, 500]].forEach(([width, height]) => {
      const text = { left: 18, top: height - 160, right: width - 18, bottom: height - 30 };
      const slot = memorySlot({ width, height }, text, { left: 18, top: 76, right: 160, bottom: 148 });
      const unit = Math.min(width, height);
      const middle = height / 2 - slot.y * unit / 2;
      const half = slot.zoom * unit * 0.57;
      expect(middle - half).toBeGreaterThanOrEqual(148);
      expect(middle + half).toBeLessThanOrEqual(text.top);
    });
    const wide = memorySlot({ width: 1100, height: 620 },
      { left: 28, top: 400, right: 370, bottom: 560 }, { left: 780, top: 460, right: 1070, bottom: 570 });
    expect(550 + wide.x * 310).toBeCloseTo(575);
    expect(memorySlot({ width: 1, height: 1 }, { left: 0, top: 0, right: 0, bottom: 0 }, { left: 0, top: 0, right: 0, bottom: 0 }).zoom).toBe(0.7);
  });

  it('keeps the camera close to the page even after a flick', () => {
    expect(followScroll(0, 4000, 0.1, 200)).toBe(3800);
    expect(followScroll(4000, 0, 0.1, 200)).toBe(200);
    expect(followScroll(100, 200, 0.5, 200)).toBe(150);
    expect(followScroll(199.9, 200, 0.5, 200)).toBe(200);
  });
});

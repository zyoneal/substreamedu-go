import { readFileSync } from 'fs';
import { join } from 'path';
import { buildCity } from './city.logic';
import { exampleCards, pickCards, shuffleCards } from './recall.logic';

describe('recall cards', () => {
  it('keeps long single-line phrases legible without changing the two-row composition', () => {
    const [phrase] = pickCards([{ word: 'take your time', answer: 'не торопись' }], 'ru');
    expect(phrase.pair.front).toEqual(['TAKE YOUR TIME', '']);
    expect(phrase.pair.height).toBeLessThan(0.4);
    const [split] = pickCards([{ word: 'take into account', answer: 'брати до уваги' }], 'uk');
    expect(split.pair.front).toEqual(['TAKE INTO', 'ACCOUNT']);
    expect(split.pair.height).toBeGreaterThan(phrase.pair.height * 2);
    expect(split.pair.height).toBeLessThan(0.5);
  });

  it('drops repeats and phrases that are too long, without truncating the deck', () => {
    const long = { word: 'it goes without saying that this never ends', answer: 'само собою зрозуміло, що це ніколи не закінчиться' };
    const words = ['odd', 'Odd', 'notice', 'reluctant', 'acknowledge', 'despite', 'hardly'].map(word => ({ word, answer: 'слово' }));
    const cards = pickCards([long, ...words], 'uk');
    expect(cards).toHaveLength(6);
    expect(new Set(cards.map(card => card.word.toLowerCase())).size).toBe(6);
    expect(cards.some(card => card.word === long.word)).toBe(false);
  });

  it('has an example in the language of the visitor', () => {
    expect(exampleCards('uk')).toContainEqual(expect.objectContaining({ answer: 'на сьогодні досить' }));
  });

  it('avoids the previous card even if the shuffle leaves it first', () => {
    const cards = exampleCards('en');
    const next = shuffleCards(cards, cards[0], () => 0.99);
    expect(next[0]).not.toBe(cards[0]);
    expect(new Set(next)).toEqual(new Set(cards));
  });
});

describe('dictionary city', () => {
  const count = (city: ReturnType<typeof buildCity>, kind: string) => city.blocks.filter(block => block.kind === kind).length;

  it('gives every word a building while they fit', () => {
    const city = buildCity({ mastered: 3, learning: 2, new: 1 });
    expect(city.wordsPerBlock).toBe(1);
    expect([count(city, 'mastered'), count(city, 'learning'), count(city, 'new')]).toEqual([3, 2, 1]);
  });

  it('scales down a large dictionary without losing a small group or two buildings on one plot', () => {
    const city = buildCity({ mastered: 9000, learning: 30, new: 5 });
    expect(city.wordsPerBlock).toBe(61);
    expect(city.blocks.length).toBeLessThanOrEqual(153);
    expect(count(city, 'new')).toBe(1);
    expect(new Set(city.blocks.map(block => `${block.column} ${block.row}`)).size).toBe(city.blocks.length);
  });
});

it('keeps the sculpture visible: the first screen and the dictionary rooms share only the button style', () => {
  const classes = (file: string) => new Set(
    Array.from(readFileSync(join(__dirname, 'components', file), 'utf8').matchAll(/styles\.(\w+)/g), match => match[1]),
  );
  const rooms = classes('DictionaryRooms.tsx');
  expect(Array.from(classes('TodayScene.tsx')).filter(name => rooms.has(name))).toEqual(['boxButton']);
});

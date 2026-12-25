import { buildCity } from './city.logic';
import { exampleCard, pickCards } from './recall.logic';

describe('recall cards', () => {
  it('drops repeats and phrases that are too long, and keeps at most five', () => {
    const long = { word: 'it goes without saying that this never ends', answer: 'само собою зрозуміло, що це ніколи не закінчиться' };
    const words = ['odd', 'Odd', 'notice', 'reluctant', 'acknowledge', 'despite', 'hardly'].map(word => ({ word, answer: 'слово' }));
    const cards = pickCards([long, ...words], 'uk', () => 0);
    expect(cards).toHaveLength(5);
    expect(new Set(cards.map(card => card.word.toLowerCase())).size).toBe(5);
    expect(cards.some(card => card.word === long.word)).toBe(false);
  });

  it('has an example in the language of the visitor', () => {
    expect(exampleCard('uk')).toMatchObject({ word: 'call it a day', answer: 'на сьогодні досить' });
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

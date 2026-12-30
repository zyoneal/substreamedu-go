import { createRoomPlan, FIRST_ROOM, flatText, pullAnswer, PULL, roomPhrase, sayingPhrase, toneOf } from './room.logic';

const card = { key: '1', room: 'video' as const, word: 'odd', translation: 'дивний', definition: 'strange', production: false };

describe('rooms of a practice session', () => {
  it('keeps the room of a repeated phrase and never gives neighbours the same one', () => {
    const plan = createRoomPlan();
    const rooms = Array.from({ length: 14 }, (_, id) => plan(id));
    expect(rooms.every((room, i) => !i || room !== rooms[i - 1])).toBe(true);
    expect(rooms).not.toContain('open');
    expect(rooms[0]).toBe(FIRST_ROOM);
    expect(plan(3)).toBe(rooms[3]);
    expect(toneOf('open')).toBe('light');
    expect(toneOf('film')).toBe('dark');
  });

  it('turns from the word to its meaning, and back for a production card', () => {
    expect(roomPhrase(card, 'uk')).toMatchObject({ question: 'odd', answer: 'дивний', turns: [0, 1] });
    expect(roomPhrase({ ...card, production: true }, 'uk')).toMatchObject({ question: 'дивний', answer: 'odd', turns: [1, 0] });
  });

  it('does not turn when only the word can be carved', () => {
    const phrase = roomPhrase({ ...card, translation: 'те, що важко пояснити одним словом'.replace(',', '') + ' '.repeat(3) + 'або навіть цілим довгим реченням' }, 'uk');
    expect(phrase.turns).toEqual([0, 0]);
    expect(phrase.pair).toMatchObject({ front: ['ODD', ''], side: ['ODD', ''] });
  });

  it('shows the answer in place of a phrase that is too long to carve', () => {
    const word = 'The meeting was postponed until further notice';
    expect(roomPhrase({ ...card, word, translation: 'Зустріч відклали до подальшого повідомлення' }, 'uk')).toMatchObject({ pair: null, turns: [0, 1] });
    expect(roomPhrase({ ...card, word, translation: 'довго '.repeat(40) }, 'uk').turns).toEqual([0, 0]);
    expect(roomPhrase({ ...card, word, translation: '', definition: '' }, 'uk').turns).toEqual([0, 0]);
  });

  it('never shows the meaning of a production card on a word-only sculpture', () => {
    expect(roomPhrase({ ...card, production: true, translation: 'x'.repeat(80) }, 'uk').pair).toBeNull();
  });

  it('leaves a phrase without any letters to the page', () => {
    expect(roomPhrase({ ...card, word: '…', translation: '' }, 'uk').pair).toBeNull();
    expect(flatText('…', 'en').text).toBe('…');
  });

  it('leaves enough room for the full translation when WebGL is unavailable', () => {
    const word = flatText('финансирование', 'ru');
    expect(word.text).toBe('ФИНАНСИРОВАНИЕ');
    expect(word.width * word.text.length).toBeLessThanOrEqual(160);
    expect(flatText('odd', 'en').width).toBe(24);
  });

  it('never cuts the phrase or its flat answer at a comma', () => {
    expect(roomPhrase({ ...card, word: 'Well, I never' }, 'uk')).toMatchObject({ pair: null, turns: [0, 1] });
    expect(flatText('Якщо хочеш, їдь зараз.', 'uk').text).toBe('ЯКЩО ХОЧЕШ, ЇДЬ ЗАРАЗ');
  });

  it('has a saying for the start and the finish in the language of the visitor', () => {
    expect(sayingPhrase('finish', 'open', 'film', 'uk')).toMatchObject({ question: 'LET’S CALL IT A DAY', turns: [0, 1] });
  });

  it('counts a long or a quick drag as an answer', () => {
    expect(pullAnswer(PULL + 1, 0)).toBe(1);
    expect(pullAnswer(-PULL - 1, 0)).toBe(-1);
    expect(pullAnswer(40, 0)).toBe(0);
    expect(pullAnswer(40, 900)).toBe(1);
    expect(pullAnswer(40, -900)).toBe(0);
  });
});

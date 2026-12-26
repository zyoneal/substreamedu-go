import { composePair, composeWord } from '../../PhraseStage/compose';
import type { StageRoom } from '../../PhraseStage/stage';
import { meaningsFor, PHRASES } from '../../HomePage/scene/phrases';

export type RoomColor = 'film' | 'video' | 'book' | 'song' | 'memory' | 'city' | 'open' | 'class' | 'me' | 'bot' | 'lesson';

/** The golden room is where a session starts and ends; every phrase stands in one of the others. */
const PHRASE_ROOMS: readonly RoomColor[] = ['video', 'film', 'book', 'city', 'song', 'memory'];
/** Where every session begins, known before its cards are loaded. */
export const FIRST_ROOM = PHRASE_ROOMS[0];
const PALE: readonly RoomColor[] = ['song', 'memory', 'open', 'class', 'me', 'bot', 'lesson'];
export const toneOf = (room: RoomColor): 'light' | 'dark' => (PALE.includes(room) ? 'light' : 'dark');

/** A phrase keeps its room for the whole session, so a repeated one is met where it was left. */
export function createRoomPlan(): (id: string | number) => RoomColor {
  const rooms = new Map<string | number, RoomColor>();
  return id => {
    const known = rooms.get(id);
    if (known) return known;
    const room = PHRASE_ROOMS[rooms.size % PHRASE_ROOMS.length];
    rooms.set(id, room);
    return room;
  };
}

export interface RoomPhrase {
  readonly key: string;
  readonly room: RoomColor;
  /** Asked for and answered: the word and its meaning, or the other way round. */
  readonly question: string;
  readonly answer: string;
  readonly pair: StageRoom['pair'];
  /** Where the sculpture stands before and after the answer: 0 is the English side. */
  readonly turns: readonly [number, number];
}

/** Longer flat text would be too small to read. */
const FLAT_LIMIT = 140;

interface CardTexts {
  readonly key: string;
  readonly room: RoomColor;
  readonly word: string;
  readonly translation: string;
  readonly definition: string;
  /** The meaning is shown first and the word has to be recalled. */
  readonly production: boolean;
}

export function roomPhrase({ key, room, word, translation, definition, production }: CardTexts, language: string): RoomPhrase {
  const answer = translation.trim() || definition.trim();
  // Carving keeps the text before the first comma: right for a list of meanings, wrong for the phrase to learn.
  const carvable = !/[,;]/.test(word);
  const both = carvable ? composePair(word, answer, translation.trim() ? language : 'en') : null;
  if (production) return { key, room, question: answer, answer: word, pair: both, turns: [1, 0] };
  const pair = both || (carvable ? composeWord(word) : null);
  // A flat phrase gives its place to the answer: under a long phrase the text with it can be below the window.
  const turns = both || (!pair && answer && answer.length <= FLAT_LIMIT) ? 1 : 0;
  return { key, room, question: word, answer, pair, turns: [0, turns] };
}

/** A phrase of the homepage that says what this screen is about. */
export function sayingPhrase(key: string, room: RoomColor, id: 'film' | 'video', locale: string): RoomPhrase {
  const index = PHRASES.findIndex(phrase => phrase.id === id);
  const { text, lines } = meaningsFor(locale)[index];
  return {
    key, room, question: PHRASES[index].lines.join(' '), answer: text, pair: { front: PHRASES[index].lines, side: lines, height: 1 }, turns: [0, 1],
  };
}

export interface FlatText { readonly text: string; readonly width: number; readonly height: number }

/** The whole text, so half a sentence never passes for the answer. Size of a text set in condensed capitals, in percent of the width and the height of its box. */
export function flatText(text: string, language: string): FlatText {
  const capitals = text.trim().replace(/\s+/g, ' ').replace(/(?!^)[.…]+$/, '').toLocaleUpperCase(language === 'tr' ? 'tr' : undefined);
  const letters = Array.from(capitals).length;
  const rows = letters <= 12 ? 1 : letters <= 40 ? 2 : 3;
  const longest = Math.max(...capitals.split(' ').map(word => Array.from(word).length));
  const row = Math.max(longest, Math.ceil(letters / rows * 1.25));
  return { text: capitals, width: Math.min(24, 190 / row), height: 100 / rows };
}

/** How far a dragged phrase has to go to count as an answer, in pixels. */
export const PULL = 110;
const FLICK = 700;

/** -1 forgot, 1 remembered, 0 let go too early. `speed` in pixels per second. */
export function pullAnswer(distance: number, speed: number): -1 | 0 | 1 {
  if (Math.abs(distance) > PULL) return distance > 0 ? 1 : -1;
  if (Math.abs(speed) > FLICK && Math.sign(speed) === Math.sign(distance)) return distance > 0 ? 1 : -1;
  return 0;
}

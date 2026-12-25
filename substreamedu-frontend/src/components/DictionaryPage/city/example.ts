import { meaningsFor, PHRASES } from '../../HomePage/scene/phrases';
import type { CityWord } from './plan';

const EMPTY_PLOTS = 30;

/** Shown, and labelled as an example, until the first word is saved. */
export function exampleWords(locale: string): CityWord[] {
  const known = PHRASES.map(({ lines }, i): CityWord => ({
    id: -1 - i, word: lines.join(' ').trim(), meaning: meaningsFor(locale)[i].text, level: i < 3 ? 'mastered' : 'learning', step: 6 - i,
  }));
  return known.concat(Array.from({ length: EMPTY_PLOTS }, (_, i): CityWord =>
    ({ id: -100 - i, word: '', meaning: '', level: 'new', step: 0 })));
}

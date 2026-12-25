import type { RecallPhrase } from '../../services/DictionaryService';
import { CURATED_GUEST_CARDS } from '../LearningPage/utils/guestMiniSession';
import { meaningsFor, PHRASES } from '../HomePage/scene/phrases';
import { composePair, StagePair } from '../PhraseStage/compose';

export interface RecallCard extends RecallPhrase { readonly pair: StagePair }

/** Each phrase is one texture of the sculpture; five are enough for a short warm-up. */
const MAX_CARDS = 5;

/** Random phrases of the learner that are short enough to be carved. */
export function pickCards(phrases: readonly RecallPhrase[], language: string, random: () => number = Math.random): RecallCard[] {
  const seen = new Set<string>();
  const cards = phrases.reduce<RecallCard[]>((all, phrase) => {
    const key = phrase.word.toLowerCase();
    const pair = seen.has(key) ? null : composePair(phrase.word, phrase.answer, language);
    seen.add(key);
    return pair ? all.concat({ ...phrase, pair }) : all;
  }, []);
  for (let i = cards.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return cards.slice(0, MAX_CARDS);
}

/** Shown, and labelled as an example, until the dictionary has something to carve. */
export function exampleCard(locale: string): RecallCard {
  const meaning = meaningsFor(locale)[0];
  return {
    word: CURATED_GUEST_CARDS[0].word,
    answer: meaning.text,
    pair: { front: PHRASES[0].lines, side: meaning.lines, height: 1 },
  };
}

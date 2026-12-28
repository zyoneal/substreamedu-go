import type { RecallPhrase } from '../../services/DictionaryService';
import { meaningsFor, PHRASES } from '../HomePage/scene/phrases';
import { composePair, StagePair } from '../PhraseStage/compose';

export interface RecallCard extends RecallPhrase { readonly pair: StagePair }

export function shuffleCards(source: readonly RecallCard[], previous?: RecallCard, random = Math.random): RecallCard[] {
  const cards = [...source];
  for (let i = cards.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  if (cards.length > 1 && cards[0] === previous) {
    const j = 1 + Math.floor(random() * (cards.length - 1));
    [cards[0], cards[j]] = [cards[j], cards[0]];
  }
  return cards;
}

export function pickCards(phrases: readonly RecallPhrase[], language: string, seen = new Set<string>()): RecallCard[] {
  const cards: RecallCard[] = [];
  for (const phrase of phrases) {
    const key = phrase.word.trim().toLowerCase();
    if (seen.has(key)) continue;
    const pair = composePair(phrase.word, phrase.answer, language);
    if (!pair) continue;
    seen.add(key);
    // The warm-up is wide enough for a lower block when both faces use just one long row.
    const shorter = Math.min(Array.from(pair.front[0]).length, Array.from(pair.side[0]).length);
    const height = !pair.front[1] && !pair.side[1] && shorter > 9
      ? Math.min(pair.height, Math.max(0.32, 4 / shorter)) : pair.height;
    cards.push({ ...phrase, pair: { ...pair, height } });
  }
  return shuffleCards(cards);
}

export function exampleCards(locale: string): RecallCard[] {
  const meanings = meaningsFor(locale);
  return shuffleCards(PHRASES.map(({ lines }, i) => ({
    word: lines.join(' ').toLowerCase(),
    answer: meanings[i].text,
    pair: { front: lines, side: meanings[i].lines, height: 1 },
  })));
}

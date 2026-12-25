import { useCallback, useEffect, useState } from 'react';
import { DictionaryService } from '../../services/DictionaryService';
import { exampleCard, pickCards, RecallCard } from './recall.logic';

export type Recall =
  | { readonly state: 'loading' | 'failed' }
  | { readonly state: 'ready'; readonly cards: readonly RecallCard[]; readonly example: boolean };

/** Phrases for the sculpture. `beginner` is undefined until the dashboard numbers have loaded. */
export function useRecall(beginner: boolean | undefined, locale: string): { recall: Recall; retry: () => void } {
  const [recall, setRecall] = useState<Recall>({ state: 'loading' });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (beginner === undefined) return;
    if (beginner) {
      setRecall({ state: 'ready', cards: [exampleCard(locale)], example: true });
      return;
    }
    let active = true;
    setRecall({ state: 'loading' });
    DictionaryService.fetchRecallPhrases().then(phrases => {
      if (!active) return;
      const cards = pickCards(phrases, locale);
      setRecall({ state: 'ready', cards: cards.length ? cards : [exampleCard(locale)], example: !cards.length });
    }).catch(() => { if (active) setRecall({ state: 'failed' }); });
    return () => { active = false; };
  }, [beginner, locale, attempt]);
  const retry = useCallback(() => setAttempt(value => value + 1), []);
  return { recall, retry };
}

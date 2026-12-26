import { useEffect, useState } from 'react';
import { DictionaryService } from '../../services/DictionaryService';
import { exampleCards, pickCards, RecallCard, shuffleCards } from './recall.logic';

type Recall =
  | { state: 'loading' }
  | { state: 'failed'; retry: () => void }
  | { state: 'ready'; cards: RecallCard[]; example: boolean; more?: () => void };

/** Keep the visited pages for subsequent shuffles, without downloading the whole dictionary on mount. */
export function useRecall(beginner: boolean | undefined, locale: string): Recall {
  const [recall, setRecall] = useState<Recall>({ state: 'loading' });
  useEffect(() => {
    setRecall({ state: 'loading' });
    if (beginner === undefined) return;
    let active = true;
    let cursor: number | null = beginner ? null : 0;
    const seen = new Set<string>();
    const pool: RecallCard[] = [];
    let example = false;
    let previous: RecallCard | undefined;

    const load = async () => {
      try {
        let cards: RecallCard[] = [];
        while (cursor !== null && !cards.length) {
          setRecall({ state: 'loading' });
          const page = await DictionaryService.fetchRecallPhrases(cursor);
          if (!active) return;
          cursor = page.nextCursor;
          cards = pickCards(page.phrases, locale, seen);
          pool.push(...cards);
        }
        if (!pool.length) {
          example = true;
          pool.push(...exampleCards(locale));
        }
        if (!cards.length) cards = shuffleCards(pool, previous);
        previous = cards[cards.length - 1];
        const more = cursor !== null || pool.length > 1 ? load : undefined;
        setRecall({ state: 'ready', cards, example, more });
      } catch {
        if (active) setRecall({ state: 'failed', retry: load });
      }
    };
    void load();
    return () => { active = false; };
  }, [beginner, locale]);
  return recall;
}

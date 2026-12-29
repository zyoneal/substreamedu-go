import { useEffect, useMemo, useState } from 'react';
import type { WordLevel } from '../DictionaryPage/city/plan';
import type { useDictionaryItemsSession } from './useDictionaryItemsSession';

export function useCollectionFilter({ items, levels, hasMore, moreFailed, loadMore }: ReturnType<typeof useDictionaryItemsSession>) {
  const [query, setQuery] = useState('');
  const [level, setLevel] = useState<WordLevel | null>(null);
  const term = query.trim().toLowerCase();
  const filtered = Boolean(term || level);

  // There is no server-side search within a resource. Stop requesting pages as soon as filters are cleared.
  useEffect(() => {
    if (filtered && hasMore && !moreFailed) loadMore();
  }, [filtered, hasMore, moreFailed, loadMore, items]);

  const counts = useMemo(() => {
    const byLevel = { mastered: 0, learning: 0, new: 0 };
    for (const item of items) {
      const status = levels.get(item.id);
      if (!status) return null;
      byLevel[status]++;
    }
    return byLevel;
  }, [items, levels]);

  const visible = useMemo(() => {
    if (!filtered) return items;
    return items.filter(item => (!level || levels.get(item.id) === level) && (!term ||
      [item.highlightedText, item.translatedText, item.definition, item.context, item.note]
        .some(field => field?.toLowerCase().includes(term))));
  }, [items, filtered, term, level, levels]);

  return { query, setQuery, level, setLevel, filtered, visible, counts: hasMore ? null : counts };
}

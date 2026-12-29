import { useCallback, useEffect, useRef, useState } from 'react';
import type { DictionaryItem } from './useDictionaryItemsSession';

interface Selection { id: number | null; pending?: 'next' | 'last' }

export function useWallSelection(items: DictionaryItem[], hasMore: boolean, failed: boolean, loadMore: () => Promise<boolean>, editing: boolean) {
  const [selection, setSelection] = useState<Selection>({ id: null });
  const { id, pending } = selection;
  const index = id === null ? -1 : items.findIndex(item => item.id === id);
  const pick = useCallback((value: number | null) => setSelection({ id: value }), []);

  // Store the intent, not a callback on the request. Closing or picking another word cancels the step.
  useEffect(() => {
    if (!pending || failed) return;
    if (pending === 'next' && items[index + 1]) pick(items[index + 1].id);
    else if (hasMore) loadMore();
    else pick(items[pending === 'last' ? items.length - 1 : 0]?.id ?? null);
  }, [pending, items, index, hasMore, failed, loadMore, pick]);

  const move = (step: 1 | -1) => {
    if (!items.length) return;
    const next = index < 0 && step < 0 ? -1 : index + step;
    if (hasMore && (next >= items.length || next < 0)) {
      setSelection({ id, pending: next < 0 ? 'last' : 'next' });
      return;
    }
    pick(items[(next + items.length) % items.length].id);
  };

  const page = useRef<HTMLElement>(null);
  const close = () => {
    page.current?.querySelector<HTMLButtonElement>('li button[aria-pressed="true"]')?.focus({ preventScroll: true });
    pick(null);
  };

  const keys = useRef({ move, close });
  keys.current = { move, close };
  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      if (editing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.defaultPrevented) return;
      if ((event.target as Element | null)?.closest?.('input, textarea, select, [contenteditable], [role="dialog"], [role="menu"]')) return;
      if (event.key === 'ArrowRight') keys.current.move(1);
      else if (event.key === 'ArrowLeft') keys.current.move(-1);
      else if (event.key === 'Escape') keys.current.close();
      else return;
      event.preventDefault();
    };
    window.addEventListener('keydown', press);
    return () => window.removeEventListener('keydown', press);
  }, [editing]);

  return { page, index, word: items[index], pick, move, close, pending: Boolean(pending) };
}

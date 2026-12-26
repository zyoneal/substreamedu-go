import { useEffect, useRef } from 'react';
import type { DictionaryItem } from '../hooks/useFlashcardsSession';

/** Other cards are a new task: everything about the last one is dropped and the page shows the new words. `start` must be stable. */
export function useNewTask(cards: readonly DictionaryItem[], start: () => void) {
    const task = cards.map(card => card.id).join('-');
    const last = useRef(task);
    useEffect(() => {
        start();
        if (last.current !== task) document.documentElement.scrollTop = 0;
        last.current = task;
    }, [task, start]);
}

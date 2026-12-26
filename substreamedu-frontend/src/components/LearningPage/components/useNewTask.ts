import { useEffect, useRef } from 'react';

/** Other cards are a new task: everything about the last one is dropped and the page shows the new words. `start` must be stable. */
export function useNewTask(cards: readonly { id: number }[], start: () => void) {
    const task = cards.map(card => card.id).join('-');
    const last = useRef(task);
    useEffect(() => {
        start();
        if (last.current !== task) document.documentElement.scrollTop = 0;
        last.current = task;
    }, [task, start]);
}

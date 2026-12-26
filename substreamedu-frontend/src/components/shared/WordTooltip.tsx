import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import styles from './WordTooltip.module.css';

export interface WordTooltipState {
    text: string;
    /** The middle of the word in the window. */
    x: number;
    /** The upper edge of the word in the window. */
    y: number;
}

const GAP = 6;
const EDGE = 12;

/** The translation of a saved word under the cursor: it stands above the word and stays inside the window. */
export function WordTooltip({ tooltip }: { tooltip: WordTooltipState | null }) {
    const ref = useRef<HTMLDivElement>(null);
    const [scrolledAway, setScrolledAway] = useState<WordTooltipState | null>(null);
    const shown = tooltip === scrolledAway ? null : tooltip;

    useLayoutEffect(() => {
        const element = ref.current;
        if (!element || !shown) return;
        // Whole pixels, or the letters are blurred.
        const { offsetWidth: width, offsetHeight: height } = element;
        element.style.left = `${Math.round(Math.max(EDGE, Math.min(shown.x - width / 2, window.innerWidth - EDGE - width)))}px`;
        element.style.top = `${Math.round(Math.max(EDGE, shown.y - GAP - height))}px`;
    }, [shown]);

    useEffect(() => {
        if (!shown) return undefined;
        const handleScroll = () => setScrolledAway(shown);
        window.addEventListener('scroll', handleScroll, true);
        return () => window.removeEventListener('scroll', handleScroll, true);
    }, [shown]);

    if (!shown) return null;
    return createPortal(<div ref={ref} className={styles.tooltip} role="tooltip">{shown.text}</div>, document.fullscreenElement || document.body);
}

import React, { useLayoutEffect, useRef, useState } from 'react';
import styles from './TurningSolid.module.css';

export type SolidTone = 'word' | 'translation' | 'action' | 'done';

export interface SolidFace {
    /** Another key turns the solid to a new side. */
    key: string;
    tone: SolidTone;
    content: React.ReactNode;
}

interface Props {
    face: SolidFace;
    /** Something is being waited for: the solid rocks. */
    isBusy?: boolean;
    className?: string;
}

const SIDES = [0, 1, 2, 3];

/** A four-sided bar: what is new comes from below and what was there goes to the upper side. The height is `--h`. */
export function TurningSolid({ face, isBusy = false, className = '' }: Props) {
    const [{ turn, sides }, setSides] = useState<{ turn: number; sides: (SolidFace | null)[] }>({ turn: 0, sides: [face, null, null, null] });
    const front = turn % 4;
    if (sides[front]?.key !== face.key) {
        setSides({ turn: turn + 1, sides: SIDES.map(side => (side === (turn + 1) % 4 ? face : side === front ? sides[front] : null)) });
    }
    return (
        <div className={`${styles.place} ${className}`} data-tone={face.tone}>
            <div className={styles.solid} data-busy={isBusy} style={{ '--turn': turn } as React.CSSProperties}>
                {SIDES.map(side => {
                    const isFront = side === front;
                    const shown = isFront ? face : sides[side];
                    return (
                        <div key={side} className={styles.side} data-front={isFront} data-tone={shown?.tone ?? face.tone} aria-hidden={!isFront}
                            style={{ '--side': side } as React.CSSProperties}>
                            <div className={styles.content}>{isFront ? face.content : shown?.content}</div>
                        </div>
                    );
                })}
                <div className={styles.cap} />
            </div>
        </div>
    );
}

const LARGEST = 30;
const SMALLEST = 15;
/** A long word is rather small than broken. */
const SMALLEST_WORD = 11;

/** Text on a side: as large as the side allows; only a really long one makes the bar higher. */
export function SideText({ text, lang, largest = LARGEST }: { text: string; lang?: string; largest?: number }) {
    const ref = useRef<HTMLSpanElement>(null);
    useLayoutEffect(() => {
        const span = ref.current;
        const row = span?.closest<HTMLElement>('[data-solids]');
        if (!span || !row) return undefined;
        const fit = () => {
            if (!span.closest('[data-front="true"]')) return;
            row.style.removeProperty('--h');
            const room = row.clientHeight - 16;
            let letter = largest;
            const isWide = () => span.scrollWidth > span.clientWidth;
            span.style.overflowWrap = 'normal';
            span.style.fontSize = `${letter}px`;
            while (isWide() ? letter > SMALLEST_WORD : letter > SMALLEST && span.offsetHeight > room) {
                letter -= 1;
                span.style.fontSize = `${letter}px`;
            }
            span.style.overflowWrap = 'anywhere';
            if (span.offsetHeight > room) row.style.setProperty('--h', `${span.offsetHeight + 16}px`);
        };
        fit();
        window.addEventListener('resize', fit);
        document.fonts?.addEventListener?.('loadingdone', fit);
        return () => {
            window.removeEventListener('resize', fit);
            document.fonts?.removeEventListener?.('loadingdone', fit);
        };
    }, [text, largest]);
    return <span ref={ref} className={styles.text} lang={lang}>{text}</span>;
}

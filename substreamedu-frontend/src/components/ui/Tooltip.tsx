import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import styles from './Tooltip.module.css';

const DELAY = 500;
/** Moving along a row of buttons shows the next hint at once. */
const WARM = 300;
const GAP = 8;
const EDGE = 8;

const tipOf = (target: EventTarget | null) =>
    target instanceof Element ? target.closest<HTMLElement>('[data-tip]:not([data-tip=""])') : null;

/**
 * Hints for every element with `data-tip="text"`, in place of the browser's `title`. The rules are those of Radix Tooltip:
 * they wait for the mouse, answer to the keyboard at once, never open by touch and leave on Escape, press or scroll.
 * One layer stands in App.tsx; a control without visible text still needs its own aria-label.
 */
export function TooltipLayer() {
    const id = useId();
    const box = useRef<HTMLDivElement>(null);
    const [anchor, setAnchor] = useState<HTMLElement | null>(null);

    useEffect(() => {
        let timer: number | undefined;
        let current: HTMLElement | null = null;
        let shown = false;
        let hiddenAt = -Infinity;
        let byTab = false;

        const hide = () => {
            window.clearTimeout(timer);
            if (shown) hiddenAt = performance.now();
            shown = false;
            setAnchor(null);
        };
        const show = (element: HTMLElement) => {
            shown = true;
            setAnchor(element);
        };
        const over = (event: PointerEvent) => {
            const element = tipOf(event.target);
            if (event.pointerType === 'touch' || element === current) return;
            const warm = shown || performance.now() - hiddenAt < WARM;
            hide();
            current = element;
            if (!element) return;
            if (warm) show(element);
            else timer = window.setTimeout(() => { if (element.isConnected) show(element); }, DELAY);
        };
        const leave = () => { hide(); current = null; };
        const focus = (event: FocusEvent) => {
            hide();
            const element = tipOf(event.target);
            // Only the control itself, and not when a closing window gives the focus back.
            if (byTab && element && element === event.target) show(element);
        };
        const key = (event: KeyboardEvent) => {
            byTab = event.key === 'Tab';
            if (!byTab) hide();
        };
        const press = () => { byTab = false; hide(); };

        document.addEventListener('pointerover', over);
        document.documentElement.addEventListener('pointerleave', leave);
        document.addEventListener('pointerdown', press, true);
        document.addEventListener('focusin', focus);
        document.addEventListener('focusout', hide);
        window.addEventListener('keydown', key, true);
        window.addEventListener('scroll', hide, true);
        window.addEventListener('blur', hide);
        return () => {
            window.clearTimeout(timer);
            document.removeEventListener('pointerover', over);
            document.documentElement.removeEventListener('pointerleave', leave);
            document.removeEventListener('pointerdown', press, true);
            document.removeEventListener('focusin', focus);
            document.removeEventListener('focusout', hide);
            window.removeEventListener('keydown', key, true);
            window.removeEventListener('scroll', hide, true);
            window.removeEventListener('blur', hide);
        };
    }, []);

    const text = anchor?.dataset.tip;

    useLayoutEffect(() => {
        const element = box.current;
        if (!element || !anchor) return undefined;
        const place = anchor.getBoundingClientRect();
        const { offsetWidth: width, offsetHeight: height } = element;
        const left = Math.max(EDGE, Math.min(place.left + place.width / 2 - width / 2, window.innerWidth - EDGE - width));
        const above = place.top - GAP - height;
        // Whole pixels, or the letters are blurred.
        element.style.left = `${Math.round(left)}px`;
        element.style.top = `${Math.round(above >= EDGE ? above : place.bottom + GAP)}px`;

        // A screen reader needs the hint only when it says more than the name.
        const name = anchor.getAttribute('aria-label') ?? anchor.textContent?.trim();
        if (name === text || anchor.hasAttribute('aria-describedby')) return undefined;
        anchor.setAttribute('aria-describedby', id);
        return () => anchor.removeAttribute('aria-describedby');
    }, [anchor, id, text]);

    if (!anchor || !text) return null;
    return createPortal(
        <div key={text} ref={box} id={id} role="tooltip" className={styles.tooltip}>{text}</div>,
        document.fullscreenElement ?? document.body
    );
}

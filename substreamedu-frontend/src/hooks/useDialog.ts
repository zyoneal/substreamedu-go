import { useEffect, useRef } from 'react';

const FOCUSABLE = 'a[href], button, input, select, textarea, iframe, video[controls], [contenteditable="true"], [tabindex]';

/** Open windows, the upper one last: only it answers to Escape and Tab. */
const opened: HTMLElement[] = [];
let unlockPage = () => {};

const lockPage = () => {
    const { style } = document.body;
    const { overflow, paddingRight } = style;
    const scrollbar = window.innerWidth - document.documentElement.clientWidth;
    style.overflow = 'hidden';
    // The page must not jump sideways when its scroll bar goes away.
    if (scrollbar > 0 && document.documentElement.clientWidth > 0) style.paddingRight = `${scrollbar}px`;
    return () => {
        style.overflow = overflow;
        style.paddingRight = paddingRight;
    };
};

const focusableIn = (dialog: HTMLElement) =>
    Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(element =>
        element.tabIndex >= 0 && !element.matches(':disabled') && getComputedStyle(element).visibility !== 'hidden'
        && (element.getClientRects().length > 0 || process.env.NODE_ENV === 'test'));

/**
 * Behavior of a modal window, the rules of Radix Dialog: the focus moves into the window, Tab stays inside, Escape closes
 * the upper window only, the page behind does not scroll, and the focus goes back to what opened the window.
 */
export function useDialog<T extends HTMLElement = HTMLDivElement>(isOpen: boolean, onClose: () => void, closeOnEscape = true) {
    const ref = useRef<T>(null);
    const latest = useRef({ onClose, closeOnEscape });
    latest.current = { onClose, closeOnEscape };

    // Read while rendering: autoFocus inside the window moves the focus before any effect runs.
    const wasOpen = useRef(false);
    const opener = useRef<Element | null>(null);
    if (isOpen && !wasOpen.current) opener.current = document.activeElement;
    wasOpen.current = isOpen;

    useEffect(() => {
        const dialog = ref.current;
        if (!isOpen || !dialog) return undefined;

        if (opened.length === 0) unlockPage = lockPage();
        opened.push(dialog);
        if (!dialog.contains(document.activeElement)) {
            if (!dialog.hasAttribute('tabindex')) dialog.tabIndex = -1;
            dialog.focus({ preventScroll: true });
        }

        const press = (event: KeyboardEvent) => {
            if (opened[opened.length - 1] !== dialog || event.defaultPrevented || event.isComposing) return;
            if (event.key === 'Escape' && latest.current.closeOnEscape) latest.current.onClose();
            if (event.key !== 'Tab') return;
            const items = focusableIn(dialog);
            const active = document.activeElement;
            const edge = event.shiftKey ? items[0] : items[items.length - 1];
            if (items.length > 0 && active !== edge && active !== dialog && dialog.contains(active)) return;
            event.preventDefault();
            (event.shiftKey ? items[items.length - 1] : items[0])?.focus();
        };
        window.addEventListener('keydown', press);

        return () => {
            window.removeEventListener('keydown', press);
            opened.splice(opened.indexOf(dialog), 1);
            if (opened.length === 0) unlockPage();
            const active = document.activeElement;
            const back = opener.current;
            // The page may have already moved the focus on purpose.
            if ((!active || active === document.body || dialog.contains(active)) && back instanceof HTMLElement && back.isConnected) {
                back.focus({ preventScroll: true });
            }
        };
    }, [isOpen]);

    return ref;
}

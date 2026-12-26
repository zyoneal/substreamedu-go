import { useEffect, useRef } from 'react';

const FOCUSABLE = 'a[href], button, input, select, textarea, iframe, video[controls], [contenteditable="true"], [tabindex]';

/** Open windows, the upper one last: only it answers to Escape and Tab. */
const opened: HTMLElement[] = [];
let unlockPage = () => {};

/** What was clicked last. Safari does not focus a button on a mouse click, so the focus alone does not tell what opened a window. */
let clicked: Element | null = null;
document.addEventListener('click', event => {
    clicked = event.target instanceof Element ? event.target.closest(FOCUSABLE) : null;
}, true);

const findOpener = () => {
    const active = document.activeElement;
    return clicked?.isConnected && active?.contains(clicked) ? clicked : active;
};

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

/** Tab stops only at the chosen radio button of a group. */
const isInChosenGroup = (dialog: HTMLElement, { name }: HTMLInputElement) =>
    Array.from(dialog.querySelectorAll<HTMLInputElement>('input[type="radio"]')).some(other => other.name === name && other.checked);

/** Tab first goes through the day, the month and the year of these fields. */
const hasParts = (element: Element | null) =>
    element instanceof HTMLInputElement && ['date', 'time', 'datetime-local', 'month', 'week'].includes(element.type);

const focusableIn = (dialog: HTMLElement) =>
    Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(element =>
        element.tabIndex >= 0 && !element.matches(':disabled') && getComputedStyle(element).visibility !== 'hidden'
        && !(element instanceof HTMLInputElement && element.type === 'radio' && !element.checked && isInChosenGroup(dialog, element))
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
    if (isOpen && !wasOpen.current) opener.current = findOpener();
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
            const index = items.indexOf(active as HTMLElement);
            const next = event.shiftKey
                ? items[index > 0 ? index - 1 : items.length - 1]
                : items[index + 1] ?? items[0];
            if (hasParts(active) && dialog.contains(active)) {
                returnTo = next;
                return;
            }
            // Every step is ours, not only the last one: Safari passes over buttons and leaves the window from its middle.
            event.preventDefault();
            next?.focus();
        };
        let returnTo: HTMLElement | undefined;
        const arrive = (event: FocusEvent) => {
            if (returnTo && !dialog.contains(event.target as Node)) returnTo.focus();
            returnTo = undefined;
        };
        window.addEventListener('keydown', press);
        document.addEventListener('focusin', arrive);

        return () => {
            window.removeEventListener('keydown', press);
            document.removeEventListener('focusin', arrive);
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

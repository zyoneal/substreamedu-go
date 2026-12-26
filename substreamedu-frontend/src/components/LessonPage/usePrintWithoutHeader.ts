import { useEffect } from 'react';

/**
 * Safari splits a page for print with the header still in its place, although "@media print" hides it, and cuts lines in two.
 * So while a lesson is printed the header is taken out of the page itself. A cancelled print ends with "afterprint" as well;
 * should that event be lost, the first touch brings the header back.
 */
export function usePrintWithoutHeader() {
  useEffect(() => {
    let restore: (() => void) | undefined;
    const show = () => {
      restore?.();
      restore = undefined;
    };
    const hide = () => {
      if (restore) return;
      const headers = Array.from(document.querySelectorAll<HTMLElement>('header')).filter(header => !header.closest('main'));
      const before = headers.map(({ style }) => [style.getPropertyValue('display'), style.getPropertyPriority('display')]);
      headers.forEach(({ style }) => style.setProperty('display', 'none', 'important'));
      restore = () => headers.forEach(({ style }, index) => style.setProperty('display', before[index][0], before[index][1]));
      // The layout has to be new before the browser splits it.
      void document.body.offsetHeight;
    };
    const events = ['afterprint', 'pointerdown', 'keydown'];
    window.addEventListener('beforeprint', hide);
    events.forEach(name => window.addEventListener(name, show, true));
    return () => {
      window.removeEventListener('beforeprint', hide);
      events.forEach(name => window.removeEventListener(name, show, true));
      show();
    };
  }, []);
}

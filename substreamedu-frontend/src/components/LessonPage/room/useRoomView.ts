import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

export type RoomView = 'new' | 'edit' | 'preview' | 'assign' | 'results';
const PARAM = 'view';

/**
 * Which part of the teacher workspace is open. Every part is an entry of the browser history, so "Back" works, but the
 * address alone opens nothing: the data of a part live in memory. Unsaved work is never left without a question.
 */
export function useRoomView() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const address = params.get(PARAM) as RoomView | null;
  const [view, setView] = useState<RoomView | null>(null);
  const [asking, setAsking] = useState(false);
  const work = useRef({ dirty: false, busy: false });
  const leaving = useRef(false);
  // An answer of the server that comes after the teacher went to another page must not bring them back.
  const here = useRef(true);
  useEffect(() => { here.current = true; return () => { here.current = false; }; }, []);

  const write = useCallback((next: RoomView | null, replace: boolean) => setParams(current => {
    const changed = new URLSearchParams(current);
    if (next) changed.set(PARAM, next); else changed.delete(PARAM);
    return changed;
  }, { replace }), [setParams]);

  const go = useCallback((next: RoomView, replace = false) => {
    if (!here.current) return;
    setView(next);
    write(next, replace);
  }, [write]);

  /** Without a question: the work is saved or thrown away. */
  const leave = useCallback(() => {
    if (!here.current) return;
    leaving.current = true;
    work.current = { dirty: false, busy: false };
    setAsking(false);
    navigate(-1);
  }, [navigate]);

  const close = useCallback(() => {
    if (work.current.busy) return;
    if (work.current.dirty) setAsking(true); else leave();
  }, [leave]);

  // An address with a part whose data are gone after a reload.
  useEffect(() => { if (address) write(null, true); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useLayoutEffect(() => {
    if (address === view) { leaving.current = false; return; }
    const { dirty, busy } = work.current;
    if (view && !address && !leaving.current && (dirty || busy)) {
      write(view, false);
      if (dirty && !busy) setAsking(true);
      return;
    }
    leaving.current = false;
    setView(address);
  }, [address]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!view || asking) return undefined;
    const press = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented && !event.isComposing) close();
    };
    window.addEventListener('keydown', press);
    return () => window.removeEventListener('keydown', press);
  }, [view, asking, close]);

  useEffect(() => { window.scrollTo(0, 0); }, [view]);

  return { view, go, close, leave, asking, stay: () => setAsking(false), work };
}

import { useEffect, useRef, useState } from 'react';

const withFile = (event: DragEvent) => Array.from(event.dataTransfer?.types ?? []).includes('Files');

/** A file can be dropped anywhere on the page. True while it is held over it. */
export function useFileDrop(onDrop: (file: File) => void): boolean {
  const [dragging, setDragging] = useState(false);
  const drop = useRef(onDrop);
  drop.current = onDrop;
  useEffect(() => {
    const over = (event: DragEvent) => {
      if (!withFile(event)) return;
      event.preventDefault();
      setDragging(true);
    };
    const leave = (event: DragEvent) => { if (!event.relatedTarget) setDragging(false); };
    const put = (event: DragEvent) => {
      if (!withFile(event)) return;
      event.preventDefault();
      setDragging(false);
      const file = event.dataTransfer?.files[0];
      if (file) drop.current(file);
    };
    window.addEventListener('dragover', over);
    window.addEventListener('dragleave', leave);
    window.addEventListener('drop', put);
    return () => {
      window.removeEventListener('dragover', over);
      window.removeEventListener('dragleave', leave);
      window.removeEventListener('drop', put);
    };
  }, []);
  return dragging;
}

const WORD = /[\p{L}\p{M}\p{N}]+(?:['’][\p{L}\p{M}\p{N}]+)*/gu;

/** Bounds of the word the offset falls strictly inside of, if any. */
const wordAround = (node: Node, offset: number): [number, number] | null => {
    if (node.nodeType !== Node.TEXT_NODE) return null;
    for (const match of Array.from((node.textContent || '').matchAll(WORD))) {
        const start = match.index ?? 0;
        const end = start + match[0].length;
        if (offset > start && offset < end) return [start, end];
    }
    return null;
};

/** The current selection, widened so that it never cuts a word in half. */
export function readWordSelection(): Selection | null {
    const selection = window.getSelection();
    if (!selection?.rangeCount || !selection.toString().trim()) return selection;

    const range = selection.getRangeAt(0);
    const head = wordAround(range.startContainer, range.startOffset);
    const tail = wordAround(range.endContainer, range.endOffset);
    if (!head && !tail) return selection;

    const whole = range.cloneRange();
    if (head) whole.setStart(range.startContainer, head[0]);
    if (tail) whole.setEnd(range.endContainer, tail[1]);
    selection.removeAllRanges();
    selection.addRange(whole);
    return selection;
}

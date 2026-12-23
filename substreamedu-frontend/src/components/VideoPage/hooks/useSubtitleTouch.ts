import { useRef, type PointerEvent } from 'react';

type Contact = PointerEvent<HTMLParagraphElement>;

// Ranges keep dictionary highlights and line breaks intact. Measure once per gesture.
function measureWords(root: HTMLElement) {
    const words: { range: Range; rect: DOMRect }[] = [];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const pattern = /[\p{L}\p{M}\p{N}]+(?:['’‐-][\p{L}\p{M}\p{N}]+)*/gu;
        const text = node.textContent || '';
        for (let match = pattern.exec(text); match; match = pattern.exec(text)) {
            const range = document.createRange();
            range.setStart(node, match.index);
            range.setEnd(node, pattern.lastIndex);
            for (const rect of Array.from(range.getClientRects())) words.push({range, rect});
        }
    }
    return words;
}

type Words = ReturnType<typeof measureWords>;

function nearest(words: Words, {clientX: x, clientY: y}: Contact) {
    let closest = -1;
    let distance = Infinity;
    words.forEach(({rect}, index) => {
        const d = Math.hypot(Math.max(rect.left - x, 0, x - rect.right), Math.max(rect.top - y, 0, y - rect.bottom));
        if (d < distance) {
            distance = d;
            closest = index;
        }
    });
    return closest;
}

export function useSubtitleTouch(pause: () => void, lookup?: (text: string, range: Range) => void) {
    const drag = useRef<{id: number; words: Words; start: number}>();
    const highlight = (event: Contact) => {
        const gesture = drag.current;
        if (!gesture || gesture.id !== event.pointerId) return;
        const {words, start} = gesture;
        const end = nearest(words, event);
        const range = words[Math.min(start, end)].range.cloneRange();
        const last = words[Math.max(start, end)].range;
        if (!event.currentTarget.contains(range.startContainer) || !event.currentTarget.contains(last.endContainer)) return;
        range.setEnd(last.endContainer, last.endOffset);
        const selection = window.getSelection();
        selection?.removeAllRanges();
        selection?.addRange(range);
        return range;
    };
    const cancel = (event: Contact) => {
        if (drag.current?.id !== event.pointerId) return;
        drag.current = undefined;
        window.getSelection()?.removeAllRanges();
    };
    return {
        onPointerDown(event: Contact) {
            if (!lookup || event.pointerType !== 'touch' || !event.isPrimary) return;
            event.preventDefault();
            pause();
            const words = measureWords(event.currentTarget);
            if (!words.length) return;
            event.currentTarget.setPointerCapture(event.pointerId);
            drag.current = {id: event.pointerId, words, start: nearest(words, event)};
            highlight(event);
        },
        onPointerMove: highlight,
        onPointerCancel: cancel,
        onLostPointerCapture: cancel,
        onPointerUp(event: Contact) {
            if (drag.current?.id !== event.pointerId) return;
            const range = highlight(event);
            drag.current = undefined;
            if (!range) return;
            const fragment = range.cloneContents();
            fragment.querySelectorAll('br').forEach(br => br.replaceWith(' '));
            const text = fragment.textContent?.replace(/\s+/g, ' ').trim();
            if (text) lookup?.(text, range);
        },
    };
}

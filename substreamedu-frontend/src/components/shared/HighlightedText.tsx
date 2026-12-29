import React from 'react';
import { orderedMatches } from '../../utils/dictionaryHighlights';
import type { DictionaryMatchIndex } from '../../utils/englishMorphology';

/** Keep external text and translations as text nodes and attributes. */
export function highlightedText(text: string, index: DictionaryMatchIndex, className: string): React.ReactNode {
    const matches = orderedMatches(text, index);
    if (!matches.length) return text;
    const parts: React.ReactNode[] = [];
    let read = 0;
    for (const { start, end, translation, originalText } of matches) {
        parts.push(text.slice(read, start), (
            <span key={start} className={className} data-translation={translation}>{originalText}</span>
        ));
        read = end;
    }
    parts.push(text.slice(read));
    return parts;
}

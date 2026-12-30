import type { TranslationProdResponse } from '../services/SubtitleService';
import { isInflectionOf } from './englishMorphology';

/** Keep an explicit drag intact. A tap without a selection is handled by the reader. */
export function readWordSelection(): Selection | null {
    const selection = window.getSelection();
    return selection?.rangeCount && !selection.isCollapsed ? selection : null;
}

/** Count the text before this range across the spans used for dictionary highlights. */
export function selectionOffset(root: Element | null, range: Range): number {
    if (!root?.contains(range.startContainer)) return 0;
    const before = range.cloneRange();
    before.selectNodeContents(root);
    before.setEnd(range.startContainer, range.startOffset);
    const raw = range.toString();
    return before.toString().length + raw.length - raw.trimStart().length;
}

const isEnd = (letter: string) => letter === '.' || letter === '!' || letter === '?' || letter === '\n';

/** The sentence around the selected occurrence, including any unselected ending. */
export function sentenceOf(text: string, selected: string, offset = 0): string | null {
    if (!selected) return null;
    const index = text.startsWith(selected, offset) ? offset : text.indexOf(selected);
    if (index === -1) return null;
    let start = index;
    while (start > 0 && !isEnd(text[start - 1])) start -= 1;
    let end = index + selected.length;
    if (isEnd(text[end - 1])) return text.slice(start, end).trim();
    while (end < text.length && !isEnd(text[end])) end += 1;
    return text.slice(start, end + 1).trim();
}

/** Only a verb in this context can replace its spelling with a validated English headword. */
export function studyWord(text: string, answer: Pick<TranslationProdResponse, 'partOfSpeech' | 'linguistic'>, language: string) {
    if (!/^(en|english)$/i.test(language) || !/^[a-z]+$/i.test(text) || answer.partOfSpeech?.toLowerCase() !== 'verb') return text;
    const lemma = answer.linguistic?.lemma?.trim().toLowerCase();
    return lemma && /^[a-z]+$/.test(lemma) && isInflectionOf(text.toLowerCase(), lemma) ? lemma : text;
}

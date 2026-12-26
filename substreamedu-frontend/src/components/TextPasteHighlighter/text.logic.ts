import { findPhraseMatch, findWordMatch } from '../../utils/englishMorphology';

export const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1'] as const;
export type Level = typeof LEVELS[number];

export interface KnownItem {
  readonly highlightedText?: string;
  readonly translatedText?: string;
  readonly definition?: string;
}

/** A word of the dictionary where it stands in the text. */
export interface KnownWord {
  readonly start: number;
  readonly end: number;
  /** As it is written in the text. */
  readonly text: string;
  /** As it is saved in the dictionary, in lower case. */
  readonly term: string;
  readonly translation: string;
}

const isEnd = (letter: string) => letter === '.' || letter === '!' || letter === '?';

/** The sentence around the first place where the selected words stand. */
export function sentenceOf(text: string, selected: string): string | null {
  const index = selected ? text.indexOf(selected) : -1;
  if (index === -1) return null;
  let start = index;
  while (start > 0 && !isEnd(text[start - 1])) start -= 1;
  let end = index + selected.length;
  while (end < text.length && !isEnd(text[end])) end += 1;
  return text.slice(start, end + 1).trim();
}

/** Words of the dictionary in the text. A phrase wins over the words it is made of. */
export function findKnownWords(text: string, items: readonly KnownItem[]): KnownWord[] {
  if (!text.trim()) return [];
  const translations = new Map<string, Set<string>>();
  items.forEach(({ highlightedText, translatedText, definition }) => {
    const term = highlightedText?.trim().toLowerCase();
    if (!term) return;
    const own = translations.get(term) ?? new Set<string>();
    const translation = translatedText?.trim() || definition?.trim();
    if (translation) own.add(translation);
    translations.set(term, own);
  });

  const found: KnownWord[] = [];
  Array.from(translations.keys()).sort((a, b) => b.length - a.length).forEach(term => {
    const find = term.includes(' ') ? findPhraseMatch : findWordMatch;
    let from = 0;
    while (from < text.length) {
      const match = find(text, term, from);
      if (!match.found) break;
      const { start, end } = match;
      if (match.isValid && start !== undefined && end !== undefined && !found.some(other => start < other.end && end > other.start)) {
        found.push({ start, end, text: text.slice(start, end), term, translation: Array.from(translations.get(term) ?? []).join(', ') });
      }
      from = match.nextSearchIndex;
    }
  });
  return found.sort((a, b) => a.start - b.start);
}

export const countTerms = (known: readonly KnownWord[]) => new Set(known.map(({ term }) => term)).size;
export const countWords = (text: string) => text.trim().split(/\s+/).filter(Boolean).length;

/** The text as nodes, so nothing in it can ever become markup. */
export function markedText(text: string, known: readonly KnownWord[], className: string): DocumentFragment {
  const page = document.createDocumentFragment();
  let from = 0;
  known.forEach(word => {
    page.append(text.slice(from, word.start));
    const mark = document.createElement('span');
    mark.className = className;
    mark.dataset.translation = word.translation;
    mark.textContent = word.text;
    page.append(mark);
    from = word.end;
  });
  page.append(text.slice(from));
  return page;
}

/** The marks on the page are already the right ones, so it is not touched and the caret stays where it is. */
export const isMarked = (page: HTMLElement, known: readonly KnownWord[]) => {
  const marks = Array.from(page.querySelectorAll<HTMLElement>('[data-translation]'));
  return marks.length === known.length
    && marks.every((mark, index) => mark.textContent === known[index].text && mark.dataset.translation === known[index].translation);
};

/** The caret counted in letters from the beginning, or null when it is somewhere else. */
export function readCaret(page: HTMLElement): number | null {
  const selection = window.getSelection();
  if (!selection?.rangeCount) return null;
  const { startContainer, startOffset } = selection.getRangeAt(0);
  if (!page.contains(startContainer)) return null;
  const before = document.createRange();
  before.selectNodeContents(page);
  before.setEnd(startContainer, startOffset);
  return before.toString().length;
}

export function placeCaret(page: HTMLElement, caret: number) {
  const walker = document.createTreeWalker(page, NodeFilter.SHOW_TEXT);
  let left = caret;
  while (walker.nextNode()) {
    const node = walker.currentNode as Text;
    if (left <= node.length) {
      window.getSelection()?.collapse(node, left);
      return;
    }
    left -= node.length;
  }
}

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

/** The text of the page with its line breaks. A block that the browser has made for a new line is a break too. */
export const textOf = (page: HTMLElement) => page.innerText ?? page.textContent ?? '';

const CARET = '\uE000';

/**
 * The text before and after the caret, the selected part is taken out; null when the caret is somewhere else.
 * The caret is read as a letter of the text, so both are counted in the same way whatever the breaks are made of.
 * The page has to be written anew after this.
 */
export function splitAtCaret(page: HTMLElement, keepsSelected = false): [string, string] | null {
  const selection = window.getSelection();
  if (!selection?.rangeCount) return null;
  const range = selection.getRangeAt(0).cloneRange();
  if (!page.contains(range.commonAncestorContainer)) return null;
  if (keepsSelected) range.collapse(true);
  else range.deleteContents();
  range.insertNode(document.createTextNode(CARET));
  const [before, after = ''] = textOf(page).split(CARET);
  return [before, after];
}

/** Where the caret stands after one text has become another: at the end of what is different. */
export function changeEnd(from: string, to: string): number {
  const shorter = Math.min(from.length, to.length);
  let start = 0;
  while (start < shorter && from[start] === to[start]) start += 1;
  let end = 0;
  while (end < shorter - start && from[from.length - 1 - end] === to[to.length - 1 - end]) end += 1;
  return to.length - end;
}

const STEPS = 100;
const PAUSE_MS = 700;

/** Undo and redo of the texts. The page is written anew to mark known words, and the browser forgets its own steps then. */
export function createHistory(now: () => number = Date.now) {
  let past: string[] = [];
  let future: string[] = [];
  let typedAt = -Infinity;
  return {
    /** `isTyped`: letters typed without a pause are one step. */
    add(before: string, isTyped = false) {
      const time = now();
      if (!isTyped || time - typedAt > PAUSE_MS) past = [...past, before].slice(-STEPS);
      typedAt = isTyped ? time : -Infinity;
      future = [];
    },
    /** The text to go to, or null when there is none. */
    step(current: string, isBack: boolean): string | null {
      const text = (isBack ? past : future).pop();
      if (text === undefined) return null;
      (isBack ? future : past).push(current);
      typedAt = -Infinity;
      return text;
    },
  };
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

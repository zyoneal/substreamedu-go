import { countTerms, countWords, findKnownWords, isMarked, markedText, placeCaret, readCaret, sentenceOf } from './text.logic';

const page = (text: string, items: Parameters<typeof findKnownWords>[1]) => {
  const known = findKnownWords(text, items);
  const box = document.createElement('div');
  document.body.append(box);
  box.append(markedText(text, known, 'known'));
  return { box, known };
};

describe('own texts', () => {
  it('finds the sentence of the selected words', () => {
    const text = 'It rained. We stayed at home! Nobody minded';
    expect(sentenceOf(text, 'stayed')).toBe('We stayed at home!');
    expect(sentenceOf(text, 'Nobody')).toBe('Nobody minded');
    expect(sentenceOf(text, 'snow')).toBeNull();
    expect(sentenceOf(text, '')).toBeNull();
  });

  it('marks saved words with every translation and lets a phrase win over its words', () => {
    const known = findKnownWords('Give up now. A flat is a flat.', [
      { highlightedText: 'up', translatedText: 'вгору' },
      { highlightedText: 'give up', translatedText: 'здатися' },
      { highlightedText: 'Flat', translatedText: 'квартира' },
      { highlightedText: 'flat', definition: 'плаский' },
      { highlightedText: '  ' },
    ]);
    expect(known.map(({ text, translation }) => [text, translation])).toEqual([
      ['Give up', 'здатися'], ['flat', 'квартира, плаский'], ['flat', 'квартира, плаский'],
    ]);
    expect(countTerms(known)).toBe(2);
    expect(countWords('  one\n two ')).toBe(2);
    expect(countWords(' ')).toBe(0);
  });

  it('never turns a text or a translation into markup', () => {
    const { box } = page('<img src=x onerror=alert(1)> flat', [{ highlightedText: 'flat', translatedText: '"><script>' }]);
    expect(box.querySelector('img, script')).toBeNull();
    expect(box.textContent).toBe('<img src=x onerror=alert(1)> flat');
    expect(box.querySelector('span')?.dataset.translation).toBe('"><script>');
  });

  it('knows when the marks are already right and keeps the caret in its place', () => {
    const { box, known } = page('A flat here', [{ highlightedText: 'flat', translatedText: 'квартира' }]);
    expect(isMarked(box, known)).toBe(true);
    expect(isMarked(box, [])).toBe(false);
    placeCaret(box, 9);
    expect(readCaret(box)).toBe(9);
    window.getSelection()?.collapse(document.body, 0);
    expect(readCaret(box)).toBeNull();
  });
});

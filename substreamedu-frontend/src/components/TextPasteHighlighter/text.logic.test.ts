import { changeEnd, countTerms, countWords, createHistory, findKnownWords, isMarked, markedText, placeCaret, sentenceOf, splitAtCaret } from './text.logic';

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
    expect(splitAtCaret(box, true)).toEqual(['A flat he', 're']);
    window.getSelection()?.collapse(document.body, 0);
    expect(splitAtCaret(box)).toBeNull();
  });

  it('takes the selected part out where a text is pasted', () => {
    const { box } = page('one two three', []);
    window.getSelection()?.setBaseAndExtent(box.firstChild as Text, 4, box.firstChild as Text, 7);
    expect(splitAtCaret(box)).toEqual(['one ', ' three']);
  });

  it('puts the caret at the end of a change', () => {
    expect(changeEnd('We set off now', 'We set off quietly now')).toBe(19);
    expect(changeEnd('aaa', 'aa')).toBe(2);
    expect(changeEnd('', 'new')).toBe(3);
    expect(changeEnd('same', 'same')).toBe(4);
  });

  it('goes back over typing without a pause in one step', () => {
    let time = 0;
    const history = createHistory(() => time);
    history.add('', true);
    time = 300;
    history.add('a', true);
    time = 2000;
    history.add('ab', true);
    history.add('abc');
    expect(history.step('abc pasted', true)).toBe('abc');
    expect(history.step('abc', true)).toBe('ab');
    expect(history.step('ab', true)).toBe('');
    expect(history.step('', true)).toBeNull();
    expect(history.step('', false)).toBe('ab');
    history.add('ab', true);
    expect(history.step('abx', false)).toBeNull();
  });
});

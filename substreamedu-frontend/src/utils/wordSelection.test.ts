import { readWordSelection, selectionOffset, sentenceOf, studyWord } from './wordSelection';

const select = (text: string, start: number, end: number) => {
    document.body.innerHTML = '<p></p>';
    const node = document.createTextNode(text);
    document.querySelector('p')!.appendChild(node);
    const range = document.createRange();
    range.setStart(node, start);
    range.setEnd(node, end);
    const selection = window.getSelection()!;
    selection.removeAllRanges();
    selection.addRange(range);
    return readWordSelection()!.toString();
};

describe('readWordSelection', () => {
    const line = "still get comprehensible input, don't stop";

    it.each([
        ['cut at the end', 'compre', 'compre'],
        ['cut at the start', 'hensible', 'hensible'],
        ['cut on both sides', 'et comp', 'et comp'],
        ['cut before an apostrophe', 'don', 'don'],
        ['whole words', 'get comprehensible', 'get comprehensible'],
        ['a trailing space', 'get ', 'get '],
    ])('%s', (_, picked, expected) => {
        const start = line.indexOf(picked);
        expect(select(line, start, start + picked.length)).toBe(expected);
    });

    it('keeps part of a hyphenated word the reader chose', () => {
        expect(select('a well-known fact', 7, 12)).toBe('known');
    });

    it('leaves an empty selection alone', () => {
        window.getSelection()!.removeAllRanges();
        expect(readWordSelection()?.toString() || '').toBe('');
    });
});

it('keeps the user selection inside an inflection', () => {
    expect(select('She loved him.', 4, 8)).toBe('love');
    expect(select('We were running.', 8, 11)).toBe('run');
});

it('counts preceding highlights and preserves the sentence at a reversed selection', () => {
    document.body.innerHTML = '<p>Their <span>love</span> was real. She <span>loved</span> him. Nobody knew.</p>';
    const root = document.querySelector('p')!;
    const node = root.lastElementChild!.firstChild!;
    window.getSelection()!.setBaseAndExtent(node, 4, node, 0);
    const range = readWordSelection()!.getRangeAt(0);
    expect(sentenceOf(root.textContent!, range.toString(), selectionOffset(root, range))).toBe('She loved him.');
    expect(sentenceOf(root.textContent!, 'She loved him.')).toBe('She loved him.');
});

describe('studyWord', () => {
    it.each([
        ['love', 'verb', 'love', 'love'],
        ['loved', 'verb', 'love', 'love'],
        ['running', 'verb', 'run', 'run'],
        ['loving', 'verb', 'love', 'love'],
        ['went', 'verb', 'go', 'go'],
        ['meeting', 'noun', 'meet', 'meeting'],
        ['boring', 'adjective', 'bore', 'boring'],
        ['turned up', 'verb', 'turn', 'turned up'],
        ['love', 'verb', 'loved', 'love'],
        ['loved', 'verb', 'like', 'loved'],
    ])('takes %s as a %s in context', (text, partOfSpeech, lemma, expected) => {
        expect(studyWord(text, { partOfSpeech, linguistic: { lemma } }, 'en')).toBe(expected);
    });
});

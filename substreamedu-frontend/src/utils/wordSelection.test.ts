import { readWordSelection } from './wordSelection';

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
        ['cut at the end', 'compre', 'comprehensible'],
        ['cut at the start', 'hensible', 'comprehensible'],
        ['cut on both sides', 'et comp', 'get comprehensible'],
        ['cut before an apostrophe', 'don', "don't"],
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

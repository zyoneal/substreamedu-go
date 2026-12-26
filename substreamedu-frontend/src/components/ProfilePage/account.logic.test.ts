import { numberSize, stackHeight, usedShare, wordSize } from './account.logic';

it('raises the solid with its number and never above the scene', () => {
    expect(stackHeight(0)).toBeCloseTo(0.2);
    expect(stackHeight(100)).toBeGreaterThan(stackHeight(10));
    expect(stackHeight(10_000_000)).toBeCloseTo(0.6);
    expect(stackHeight(-5)).toBeCloseTo(0.2);
});

it('fills a limit up to its end', () => {
    expect(usedShare(25, 100)).toBe(0.25);
    expect(usedShare(140, 100)).toBe(1);
});

it('writes a longer number in smaller letters', () => {
    expect(numberSize('9')).toBe(numberSize('42'));
    expect(numberSize('100 / 100')).toBeLessThan(numberSize('9 037'));
});

it('fits the longest word of a label, not the whole label', () => {
    expect(wordSize('Gespeicherte Wörter')).toBe(wordSize('Gespeicherte'));
    expect(wordSize('Übersetzungen')).toBeLessThan(wordSize('Переклади'));
});

import { failureText, fitParts, meaningOptions, outcomeOf, phraseHints } from './translationPopover.logic';

describe('translation popover logic', () => {
    it('keeps the first translation among the meanings and takes notes out of them', () => {
        expect(meaningOptions('бежать', ['управлять (бизнесом)', 'Бежать', ''])).toEqual([
            { text: 'бежать', isPrimary: true, source: 'primary' },
            { text: 'управлять', definition: 'бизнесом', source: 'also' },
        ]);
        expect(meaningOptions(null, null)).toEqual([]);
    });

    it('offers phrases of the sentence first and never the chosen one', () => {
        expect(phraseHints('run a', 'I want to run a business', ['business', 'run a business', 'marathon'], ['Run a', 'run away', 'run a business']))
            .toEqual(['run a business', 'run away']);
    });

    it('tells a failure from a translation', () => {
        expect(outcomeOf('привет', ['Нет связи'])).toBe('translated');
        expect(outcomeOf('Нет связи', ['Нет связи'])).toBe('failed');
        expect(outcomeOf('Error fetching translation.', [])).toBe('failed');
        expect(outcomeOf('You have reached your free limit of 100 translations', [])).toBe('limit');
    });

    it('says why a translation did not come', () => {
        const guest = failureText({ response: { status: 429, data: { code: 'guest_quota_exceeded' } } });
        expect(outcomeOf(guest, [])).toBe('guest');
        // The limit per minute is over soon, so it is worth another try.
        expect(outcomeOf(failureText({ response: { status: 429, data: {} } }), [])).toBe('failed');
        expect(failureText({ response: { status: 404 } })).toContain('nearby phrase');
        expect(failureText(undefined)).toBe('Error fetching translation.');
    });

    it('leaves out the last parts that do not fit and shows them on the other page', () => {
        const parts = [40, 40, 40].map(() => Object.assign(document.createElement('div'), { innerHTML: '<p>text</p>' }));
        const more = document.createElement('button');
        const sheet = { clientHeight: 100, get scrollHeight() { return parts.filter(part => !part.hidden).length * 40; } } as HTMLElement;
        expect(fitParts(sheet, parts, more, 0, true)).toBe(2);
        expect(parts.map(part => part.hidden)).toEqual([false, false, true]);
        expect(more.hidden).toBe(false);
        expect(fitParts(sheet, parts, more, 2, false)).toBeNull();
        expect(parts.map(part => part.hidden)).toEqual([true, true, false]);
        expect(more.hidden).toBe(false);
    });

    it('gives every part a page of its own when there is hardly any room', () => {
        const parts = [1, 2].map(() => Object.assign(document.createElement('div'), { innerHTML: '<p>text</p>' }));
        const more = document.createElement('button');
        const sheet = { clientHeight: 30, get scrollHeight() { return parts.filter(part => !part.hidden).length * 40; } } as HTMLElement;
        expect(fitParts(sheet, parts, more, 0, true)).toBe(0);
        expect(fitParts(sheet, parts, more, 0, false)).toBe(1);
        expect(fitParts(sheet, parts, more, 1, false)).toBeNull();
    });
});

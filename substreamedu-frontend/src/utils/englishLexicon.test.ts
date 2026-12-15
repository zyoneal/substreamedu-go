import {
    CLOSED_CLASS_WORDS,
    isEnglishLexiconLoaded,
    loadEnglishLexiconFromData,
    lookupLexiconForms,
    lookupLexiconLemmas,
    resetEnglishLexiconForTests,
} from './englishLexicon';

describe('englishLexicon', () => {
    beforeEach(() => {
        resetEnglishLexiconForTests();
    });

    it('returns null before hydration', () => {
        expect(isEnglishLexiconLoaded()).toBe(false);
        expect(lookupLexiconLemmas('stemmed')).toBeNull();
        expect(lookupLexiconForms('stem')).toBeUndefined();
    });

    it('decodes delta-prefixed forms and resolves dual-role lemmas', () => {
        loadEnglishLexiconFromData({
            v: 1,
            m: {
                stem: '+med,+ming,+s',
                shed: '+ding,+s',
                see: 'saw,+ing,+n,+s',
                saw: '+ed,+ing,+n,+s',
                leaf: 'leaves',
                leave: 'leaves,left,leaving',
            },
            s: 'sheer birthmark',
        });

        expect(isEnglishLexiconLoaded()).toBe(true);
        expect(lookupLexiconLemmas('stemmed')).toEqual(['stem']);
        expect(lookupLexiconLemmas('stem')).toEqual(['stem']);
        expect(lookupLexiconLemmas('shed')).toEqual(['shed']);
        expect(lookupLexiconLemmas('sheer')).toEqual(['sheer']);
        expect(lookupLexiconLemmas('birthmark')).toEqual(['birthmark']);
        expect(lookupLexiconLemmas('saw')).toEqual(['saw', 'see']);
        expect(lookupLexiconLemmas('leaves')).toEqual(['leaf', 'leave']);
        expect(lookupLexiconLemmas('unknownneologism')).toBeNull();
    });

    it('excludes closed-class function words even if present in raw input', () => {
        expect(CLOSED_CLASS_WORDS.has('she')).toBe(true);
        expect(CLOSED_CLASS_WORDS.has('the')).toBe(true);
        expect(CLOSED_CLASS_WORDS.has('her')).toBe(true);

        loadEnglishLexiconFromData({
            v: 1,
            m: {
                she: '+d,+er',
            },
            s: 'she',
        });

        expect(lookupLexiconLemmas('she')).toBeNull();
        expect(lookupLexiconLemmas('shed')).toBeNull();
    });
});

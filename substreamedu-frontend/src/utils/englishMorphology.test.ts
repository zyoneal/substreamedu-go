import {
    matchesEnglishWord,
    findWordMatch,
    findPhraseMatch,
    buildDictionaryMatchIndex,
    findAllDictionaryMatches,
} from './englishMorphology';

describe('englishMorphology', () => {
    describe('matchesEnglishWord — CVC consonant doubling', () => {
        it.each([
            ['stemmed', 'stem'],
            ['stemming', 'stem'],
            ['stemmer', 'stem'],
            ['stems', 'stem'],
            ['stopped', 'stop'],
            ['stopping', 'stop'],
            ['planned', 'plan'],
            ['planning', 'plan'],
            ['planner', 'plan'],
            ['running', 'run'],
            ['runner', 'run'],
            ['runners', 'run'],
            ['sitting', 'sit'],
            ['swimming', 'swim'],
            ['bigger', 'big'],
            ['biggest', 'big'],
            ['hotter', 'hot'],
            ['hottest', 'hot'],
            ['sadder', 'sad'],
            ['saddest', 'sad'],
            ['thinner', 'thin'],
            ['chatted', 'chat'],
            ['chatting', 'chat'],
            ['blurred', 'blur'],
            ['blurring', 'blur'],
            ['rotten', 'rot'],
            ['occurred', 'occur'],
            ['occurring', 'occur'],
            ['preferred', 'prefer'],
            ['referred', 'refer'],
            ['admitted', 'admit'],
            ['permitted', 'permit'],
            ['regretted', 'regret'],
            ['beginning', 'begin'],
            ['forgetting', 'forget'],
            ['travelled', 'travel'],
            ['traveled', 'travel'],
            ['cancelled', 'cancel'],
            ['canceled', 'cancel'],
            ['programmed', 'program'],
            ['kidnapped', 'kidnap'],
            ['equipped', 'equip'],
            ['equipping', 'equip'],
            ['quizzed', 'quiz'],
            ['quizzes', 'quiz'],
            ['gasses', 'gas'],
        ])('matches %s for saved base %s', (candidate, saved) => {
            expect(matchesEnglishWord(candidate, saved)).toBe(true);
        });
    });

    describe('matchesEnglishWord — -ic to -ick spelling change', () => {
        it.each([
            ['panicked', 'panic'],
            ['panicking', 'panic'],
            ['mimicked', 'mimic'],
            ['mimicking', 'mimic'],
            ['picnicked', 'picnic'],
            ['picnicking', 'picnic'],
            ['trafficked', 'traffic'],
            ['trafficking', 'traffic'],
            ['trafficker', 'traffic'],
        ])('matches %s for saved base %s', (candidate, saved) => {
            expect(matchesEnglishWord(candidate, saved)).toBe(true);
        });
    });

    describe('matchesEnglishWord — silent -e drop, -ie to -ying, -le to -ly', () => {
        it.each([
            ['making', 'make'],
            ['maker', 'make'],
            ['loving', 'love'],
            ['loved', 'love'],
            ['creating', 'create'],
            ['created', 'create'],
            ['using', 'use'],
            ['used', 'use'],
            ['hoping', 'hope'],
            ['hoped', 'hope'],
            ['smoking', 'smoke'],
            ['larger', 'large'],
            ['largest', 'large'],
            ['arguing', 'argue'],
            ['dying', 'die'],
            ['lying', 'lie'],
            ['tying', 'tie'],
            ['vying', 'vie'],
            ['underlying', 'underlie'],
            ['agreeing', 'agree'],
            ['agreed', 'agree'],
            ['seeing', 'see'],
        ])('matches %s for saved base %s', (candidate, saved) => {
            expect(matchesEnglishWord(candidate, saved)).toBe(true);
        });
    });

    describe('matchesEnglishWord — consonant + y -> i', () => {
        it.each([
            ['studies', 'study'],
            ['studied', 'study'],
            ['studying', 'study'],
            ['carries', 'carry'],
            ['carried', 'carry'],
            ['carrier', 'carry'],
            ['tries', 'try'],
            ['tried', 'try'],
            ['cities', 'city'],
            ['stories', 'story'],
            ['happier', 'happy'],
            ['happiest', 'happy'],
            ['easier', 'easy'],
            ['relies', 'rely'],
            ['relied', 'rely'],
            ['denied', 'deny'],
            ['buried', 'bury'],
            ['played', 'play'],
            ['playing', 'play'],
            ['paid', 'pay'],
            ['said', 'say'],
            ['laid', 'lay'],
        ])('matches %s for saved base %s', (candidate, saved) => {
            expect(matchesEnglishWord(candidate, saved)).toBe(true);
        });
    });

    describe('matchesEnglishWord — -f / -fe -> -ves plurals', () => {
        it.each([
            ['wolves', 'wolf'],
            ['knives', 'knife'],
            ['lives', 'life'],
            ['wives', 'wife'],
            ['leaves', 'leaf'],
            ['thieves', 'thief'],
            ['shelves', 'shelf'],
            ['halves', 'half'],
            ['loaves', 'loaf'],
            ['selves', 'self'],
        ])('matches %s for saved base %s', (candidate, saved) => {
            expect(matchesEnglishWord(candidate, saved)).toBe(true);
        });
    });

    describe('matchesEnglishWord — irregular verbs, plurals, comparatives', () => {
        it.each([
            ['went', 'go'],
            ['gone', 'go'],
            ['goes', 'go'],
            ['took', 'take'],
            ['taken', 'take'],
            ['began', 'begin'],
            ['begun', 'begin'],
            ['brought', 'bring'],
            ['bought', 'buy'],
            ['caught', 'catch'],
            ['taught', 'teach'],
            ['thought', 'think'],
            ['broke', 'break'],
            ['broken', 'break'],
            ['spoke', 'speak'],
            ['spoken', 'speak'],
            ['wrote', 'write'],
            ['written', 'write'],
            ['ran', 'run'],
            ['swam', 'swim'],
            ['swum', 'swim'],
            ['understood', 'understand'],
            ['withdrew', 'withdraw'],
            ['children', 'child'],
            ['men', 'man'],
            ['women', 'woman'],
            ['feet', 'foot'],
            ['teeth', 'tooth'],
            ['mice', 'mouse'],
            ['people', 'person'],
            ['crises', 'crisis'],
            ['analyses', 'analysis'],
            ['phenomena', 'phenomenon'],
            ['criteria', 'criterion'],
            ['indices', 'index'],
            ['better', 'good'],
            ['best', 'good'],
            ['worse', 'bad'],
            ['worst', 'bad'],
            ['further', 'far'],
        ])('matches %s for saved base %s', (candidate, saved) => {
            expect(matchesEnglishWord(candidate, saved)).toBe(true);
        });
    });

    describe('matchesEnglishWord — possessives & reverse inflectional matching', () => {
        it('handles straight and curly possessives', () => {
            expect(matchesEnglishWord("stem's", 'stem')).toBe(true);
            expect(matchesEnglishWord('stem\u2019s', 'stem')).toBe(true);
            expect(matchesEnglishWord("children's", 'child')).toBe(true);
        });

        it('matches base form when user saved an inflected form', () => {
            expect(matchesEnglishWord('stem', 'stemmed')).toBe(true);
            expect(matchesEnglishWord('study', 'studies')).toBe(true);
            expect(matchesEnglishWord('run', 'running')).toBe(true);
            expect(matchesEnglishWord('make', 'making')).toBe(true);
            expect(matchesEnglishWord('go', 'went')).toBe(true);
            expect(matchesEnglishWord('gone', 'went')).toBe(true);
        });

        it('does NOT over-match reverse derivational forms', () => {
            expect(matchesEnglishWord('art', 'artist')).toBe(false);
            expect(matchesEnglishWord('help', 'helpful')).toBe(false);
            expect(matchesEnglishWord('beauty', 'beautiful')).toBe(false);
        });
    });

    describe('matchesEnglishWord — strict false-positive guards', () => {
        it.each([
            ['system', 'stem'],
            ['steam', 'stem'],
            ['stamina', 'stem'],
            ['card', 'car'],
            ['care', 'car'],
            ['cart', 'car'],
            ['carpet', 'car'],
            ['scar', 'car'],
            ['hope', 'hop'],
            ['hoped', 'hop'],
            ['hoping', 'hop'],
            ['tape', 'tap'],
            ['taped', 'tap'],
            ['taping', 'tap'],
            ['planet', 'plan'],
            ['plant', 'plan'],
            ['plane', 'plan'],
            ['many', 'man'],
            ['manage', 'man'],
            ['manner', 'man'],
            ['letter', 'let'],
            ['matter', 'mat'],
            ['dinner', 'din'],
            ['stared', 'star'],
            ['scared', 'scar'],
            ['hated', 'hat'],
            ['wind', 'win'],
            ['wine', 'win'],
            ['wing', 'win'],
            ['band', 'ban'],
            ['bank', 'ban'],
            ['metal', 'met'],
            ['fatal', 'fat'],
            ['panic', 'pan'],
            ['army', 'arm'],
            ['inner', 'in'],
            ['into', 'in'],
            ['only', 'on'],
            ['disposition', 'dispose'],
            ['disposition', 'disposing'],
            ['apartment', 'apart'],
            ['department', 'depart'],
        ])('rejects false positive %s for saved %s', (candidate, saved) => {
            expect(matchesEnglishWord(candidate, saved)).toBe(false);
        });
    });

    describe('findWordMatch & findPhraseMatch', () => {
        it('highlights only the saved base prefix stem inside stemmed, and full word when stem mutates', () => {
            const text = 'This issue stemmed from studies and went far.';
            const mStem = findWordMatch(text, 'stem', 0);
            expect(mStem.found).toBe(true);
            expect(mStem.isValid).toBe(true);
            expect(text.slice(mStem.start, mStem.end)).toBe('stem');

            const mStudy = findWordMatch(text, 'study', 0);
            expect(mStudy.found).toBe(true);
            expect(text.slice(mStudy.start, mStudy.end)).toBe('studies');

            const mGo = findWordMatch(text, 'go', 0);
            expect(mGo.found).toBe(true);
            expect(text.slice(mGo.start, mGo.end)).toBe('went');
        });

        it('trims possessive apostrophe-s from highlight span', () => {
            const text = "The stem's fibers are strong.";
            const match = findWordMatch(text, 'stem', 0);
            expect(match.found).toBe(true);
            expect(text.slice(match.start, match.end)).toBe('stem');
        });

        it('matches inflected phrasal verbs and plural noun phrases', () => {
            const text1 = 'It all stemmed from early exposure.';
            const m1 = findPhraseMatch(text1, 'stem from', 0);
            expect(m1.found).toBe(true);
            expect(m1.isValid).toBe(true);
            expect(text1.slice(m1.start, m1.end)).toBe('stemmed from');

            const text2 = 'She never gave up on her dream.';
            const m2 = findPhraseMatch(text2, 'give up', 0);
            expect(m2.found).toBe(true);
            expect(text2.slice(m2.start, m2.end)).toBe('gave up');

            const text3 = 'Watch out for side effects.';
            const m3 = findPhraseMatch(text3, 'side effect', 0);
            expect(m3.found).toBe(true);
            expect(text3.slice(m3.start, m3.end)).toBe('side effects');
        });

        it('does not match phrases across sentence punctuation', () => {
            const text = 'Never give, up is not an option.';
            const match = findPhraseMatch(text, 'give up', 0);
            expect(match.found).toBe(false);
        });

        it.each([
            ['nothing, bring me down', 'There is nothing\nBring me down, but nothing, bring me down', 1],
            ['well, you know', 'Well,\nyou know it', 0],
        ])('finds a phrase saved with its punctuation: %s', (term, text, before) => {
            const found = [];
            for (let at = 0; at < text.length;) {
                const match = findPhraseMatch(text, term, at);
                if (!match.found) break;
                found.push(text.slice(match.start, match.end));
                at = match.nextSearchIndex;
            }
            expect(found).toHaveLength(before + 1);
            expect(found[before].toLowerCase().replace(/\s+/g, ' ')).toBe(term);

            const all = findAllDictionaryMatches(text, buildDictionaryMatchIndex([{ term: ` ${term} `, translation: 'x' }]));
            expect(all.map(({ originalText }) => originalText).sort()).toEqual([...found].sort());
        });

        it('does not take other punctuation for the saved one', () => {
            expect(findPhraseMatch('Nothing. Bring me down', 'nothing, bring me down', 0).found).toBe(false);
        });
    });

    describe('buildDictionaryMatchIndex & findAllDictionaryMatches', () => {
        it('matches irregulars, inflected words, and phrasal verbs with longest-first precedence', () => {
            const index = buildDictionaryMatchIndex([
                { term: 'go', translation: 'идти' },
                { term: 'give', translation: 'давать' },
                { term: 'give up', translation: 'сдаваться' },
                { term: 'stem', translation: 'происходить' },
            ]);

            const text = 'She never gave up and went on while problems stemmed quickly.';
            const matches = findAllDictionaryMatches(text, index);
            const matchedTexts = matches.map((m) => m.originalText);

            expect(matchedTexts).toContain('gave up');
            expect(matchedTexts).toContain('went');
            expect(matchedTexts).toContain('stem');
            expect(matchedTexts).not.toContain('gave');
        });

        it('highlights 1,500 subtitle lines against 1,000 dictionary entries in under 300ms', () => {
            const entries = Array.from({ length: 1000 }, (_, i) => ({
                term: i === 0 ? 'dignified' : i === 1 ? 'give up' : `vocabword${i}`,
                translation: `tr${i}`,
            }));
            const index = buildDictionaryMatchIndex(entries);
            const lines = Array.from(
                { length: 1500 },
                (_, i) => `Line ${i}: This is not dignified and we never gave up on the dream.`
            );

            const start = performance.now();
            let totalMatches = 0;
            for (const line of lines) {
                totalMatches += findAllDictionaryMatches(line, index).length;
            }
            const elapsedMs = performance.now() - start;

            expect(totalMatches).toBe(3000);
            expect(elapsedMs).toBeLessThan(300);
        });
    });
});

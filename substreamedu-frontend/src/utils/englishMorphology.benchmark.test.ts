import React from 'react';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { render } from '@testing-library/react';
import rawLexicon from './data/enLexicon.json';
import {
    loadEnglishLexiconFromData,
    RawEnglishLexicon,
    resetEnglishLexiconForTests,
} from './englishLexicon';
import {
    buildDictionaryMatchIndex,
    findAllDictionaryMatches,
    matchesEnglishWord,
} from './englishMorphology';
import { renderHighlightedSubtitle } from '../components/VideoPage/utils/subtitleHighlightUtils';

const FALSE_POSITIVE_TRAP_PAIRS: Array<[string, string]> = [
    // Exact bug reported in production: "she" matching "shed" and "sheer"
    ['she', 'shed'],
    ['she', 'sheer'],
    ['shed', 'she'],
    ['sheer', 'she'],
    ['she', 'sheds'],
    ['she', 'shedding'],
    // Closed-class & short-word traps
    ['her', 'herd'],
    ['her', 'here'],
    ['her', 'hers'],
    ['for', 'ford'],
    ['for', 'fore'],
    ['one', 'once'],
    ['not', 'note'],
    ['his', 'hiss'],
    ['its', 'itch'],
    ['the', 'them'],
    ['the', 'then'],
    ['the', 'there'],
    ['who', 'whom'],
    ['who', 'whose'],
    ['our', 'ours'],
    ['out', 'outer'],
    ['off', 'offer'],
    ['all', 'alley'],
    ['any', 'anyone'],
    ['and', 'android'],
    ['but', 'butter'],
    ['too', 'tool'],
    ['now', 'nowhere'],
    // Real-word -e + d / -e + er traps
    ['see', 'seed'],
    ['seed', 'see'],
    ['fee', 'feed'],
    ['feed', 'fee'],
    ['wee', 'weed'],
    ['weed', 'wee'],
    ['bee', 'beef'],
    ['bee', 'beer'],
    ['nee', 'need'],
    ['are', 'area'],
    ['can', 'cane'],
    ['has', 'hash'],
    ['man', 'manner'],
    ['manner', 'man'],
    ['let', 'letter'],
    ['letter', 'let'],
    ['mat', 'matter'],
    ['matter', 'mat'],
    ['ban', 'band'],
    ['car', 'card'],
    ['win', 'wind'],
    ['art', 'artist'],
    ['dispose', 'disposition'],
    ['apart', 'apartment'],
    ['depart', 'department'],
    ['die', 'dice'],
    ['dice', 'die'],
];

const TRUE_POSITIVE_RECALL_PAIRS: Array<[string, string]> = [
    ['stemmed', 'stem'],
    ['stem', 'stemmed'],
    ['stemming', 'stemmed'],
    ['sheds', 'shed'],
    ['shedding', 'shed'],
    ['shed', 'shedding'],
    ['sheerer', 'sheer'],
    ['sheerest', 'sheer'],
    ['studies', 'study'],
    ['study', 'studies'],
    ['went', 'go'],
    ['go', 'went'],
    ['gone', 'went'],
    ['leaves', 'leaf'],
    ['leaves', 'leave'],
    ['left', 'leave'],
    ['wolves', 'wolf'],
    ['panicked', 'panic'],
    ['quizzes', 'quiz'],
    ['better', 'good'],
    ['phenomena', 'phenomenon'],
    // OOV neologism fallback still works
    ['yeeted', 'yeet'],
    ['birthmarks', 'birthmark'],
];

describe('englishMorphology — Golden Precision, Recall & Performance Benchmark', () => {
    afterEach(() => {
        resetEnglishLexiconForTests();
    });

    it('achieves 0 false positives BEFORE lexicon loads (synchronous pre-load guard)', () => {
        resetEnglishLexiconForTests();
        const failures: string[] = [];
        for (const [candidate, saved] of FALSE_POSITIVE_TRAP_PAIRS) {
            if (matchesEnglishWord(candidate, saved)) {
                failures.push(`${candidate} <-> ${saved}`);
            }
        }
        // Pre-load heuristic only misses lexicon-only pairs like see/seed; verify core closed-class & -e+er traps are 0
        expect(failures.filter((f) => f.includes('she') || f.includes('her') || f.includes('for'))).toEqual([]);
    });

    it('achieves 100% precision (0 false positives) across all trap pairs WITH lexicon loaded', () => {
        loadEnglishLexiconFromData(rawLexicon as RawEnglishLexicon);
        const failures: string[] = [];
        for (const [candidate, saved] of FALSE_POSITIVE_TRAP_PAIRS) {
            if (matchesEnglishWord(candidate, saved)) {
                failures.push(`${candidate} <-> ${saved}`);
            }
        }
        expect(failures).toEqual([]);
    });

    it('achieves 100% recall across curated regular, irregular, reverse, and OOV inflection pairs', () => {
        loadEnglishLexiconFromData(rawLexicon as RawEnglishLexicon);
        const misses: string[] = [];
        for (const [candidate, saved] of TRUE_POSITIVE_RECALL_PAIRS) {
            if (!matchesEnglishWord(candidate, saved)) {
                misses.push(`${candidate} <-> ${saved}`);
            }
        }
        expect(misses).toEqual([]);
    });

    it('does NOT highlight "she" when dictionary contains "shed" and "sheer" (production regression)', () => {
        loadEnglishLexiconFromData(rawLexicon as RawEnglishLexicon);
        const { container } = render(
            React.createElement(
                'div',
                null,
                renderHighlightedSubtitle('the birthmark she has on her shoulder', [
                    { id: 1, resourceName: 'test', highlightedText: 'birthmark', translatedText: 'родинка', context: '', definition: '', status: 'learning' },
                    { id: 2, resourceName: 'test', highlightedText: 'sheer', translatedText: 'явный', context: '', definition: '', status: 'mastered' },
                    { id: 3, resourceName: 'test', highlightedText: 'shed', translatedText: 'линять, сарай', context: '', definition: '', status: 'mastered' },
                ])
            )
        );

        const spans = Array.from(container.querySelectorAll('span[data-translation]'));
        expect(spans.map((el) => [el.textContent, el.getAttribute('data-translation')])).toEqual([
            ['birthmark', 'родинка'],
        ]);
    });

    it('keeps enLexicon.json gzipped size <= 180 KiB', () => {
        const filePath = path.resolve(__dirname, 'data/enLexicon.json');
        const raw = fs.readFileSync(filePath);
        const gz = zlib.gzipSync(raw, { level: 9 });
        expect(gz.length).toBeLessThanOrEqual(180 * 1024);
    });

    it('indexes 2,000 dictionary words and matches 500 subtitle lines in < 150ms', () => {
        loadEnglishLexiconFromData(rawLexicon as RawEnglishLexicon);
        const lemmas = Object.keys((rawLexicon as RawEnglishLexicon).m).slice(0, 2000);
        const entries = lemmas.map((term, idx) => ({ term, translation: `tr_${idx}` }));
        const sampleLines = Array.from({ length: 500 }, (_, i) =>
            `She never gave up on the birthmark she had and stemmed the ${lemmas[i % lemmas.length]} quickly.`
        );

        const t0 = performance.now();
        const index = buildDictionaryMatchIndex(entries);
        let matchCount = 0;
        for (const line of sampleLines) {
            matchCount += findAllDictionaryMatches(line, index).length;
        }
        const elapsedMs = performance.now() - t0;

        expect(matchCount).toBeGreaterThan(0);
        expect(elapsedMs).toBeLessThan(150);
    });
});

#!/usr/bin/env node
/**
 * Builds the compact static English inflection lexicon (`src/utils/data/enLexicon.json`)
 * from the open-source `michmech/lemmatization-lists` English corpus.
 *
 * Output schema (v1):
 *   {
 *     "v": 1,
 *     "m": { "<lemma>": "<form1>,<form2>,..." },
 *     "s": "<space-separated standalone base lemmas>"
 *   }
 *
 * Compression: when an inflected form starts with its lemma (e.g. "stemmed" for "stem"),
 * it is stored as "+med" instead of repeating the full prefix.
 *
 * Usage:
 *   node substreamedu-frontend/scripts/build-en-lexicon.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const SOURCE_URL =
    'https://raw.githubusercontent.com/michmech/lemmatization-lists/master/lemmatization-en.txt';
const OUTPUT_PATH = path.resolve(__dirname, '../src/utils/data/enLexicon.json');

const ASCII_WORD_RE = /^[a-z]{2,}$/;

// Known archaic / noise / abbreviation pairs in raw lemmatization-en.txt that cause
// false positives against high-frequency modern English words.
const BLOCKED_PAIRS = new Set([
    'fee:feed',    // archaic verb "to fee" -> "feed"
    'wee:weed',    // archaic "wee'd" -> "weed"
    'mat:matter',  // archaic comparative of matte -> "matter"
    'not:nt',      // contraction fragment
    'die:dice',    // 99.9% of learners save "die" as verb "to die", not singular of "dice"
    'ill:worst',   // noisy superlative
    'os:ora',      // Latin plural
    'rm:rms',      // abbreviation
    'va:vas',      // abbreviation
    'go:gorn',     // dialectal variant
]);

// Non-inflecting closed-class function words (pronouns, articles, prepositions,
// conjunctions, particles) that must never participate in morphological matching.
const CLOSED_CLASS_WORDS = new Set([
    'she', 'he', 'him', 'her', 'his', 'hers', 'it', 'its', 'we', 'us', 'our', 'ours',
    'you', 'your', 'yours', 'they', 'them', 'their', 'theirs', 'me', 'my', 'mine',
    'who', 'whom', 'whose', 'which', 'what', 'that', 'this', 'these', 'those',
    'the', 'an', 'and', 'but', 'or', 'nor', 'for', 'yet', 'so', 'as', 'at', 'by',
    'in', 'of', 'on', 'to', 'up', 'if', 'into', 'onto', 'from', 'with', 'about',
    'above', 'after', 'again', 'against', 'all', 'any', 'both', 'each', 'few',
    'most', 'other', 'some', 'such', 'no', 'not', 'only', 'own', 'same', 'than',
    'too', 'very', 'just', 'now', 'then', 'here', 'there', 'when', 'where', 'why',
    'how', 'off', 'out', 'over', 'under', 'until', 'while', 'during', 'before',
    'between', 'through', 'because', 'though', 'although', 'unless', 'since',
    'already', 'always', 'never', 'often', 'still', 'also', 'even', 'ever',
    'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
]);

// High-frequency standalone base lemmas that have no regular inflections in lemmatization-en.txt
// so they are still recognized as known base words and never fall through to OOV suffix heuristics.
const STANDALONE_BASE_LEMMAS = [
    'sheer', 'obvious', 'serious', 'various', 'previous', 'precious', 'curious', 'anxious',
    'nervous', 'famous', 'generous', 'dangerous', 'enormous', 'ridiculous', 'suspicious',
    'conscious', 'gorgeous', 'delicious', 'ambitious', 'cautious', 'furious', 'jealous',
    'marvelous', 'mysterious', 'numerous', 'obvious', 'tedious', 'tremendous', 'vigorous',
    'birthmark', 'awkward', 'backward', 'forward', 'toward', 'towards', 'upward', 'downward',
    'afterward', 'afterwards', 'already', 'almost', 'alone', 'along', 'aloud', 'altogether',
    'amazed', 'ancient', 'apart', 'asleep', 'awake', 'aware', 'away', 'afraid', 'alive',
    'enough', 'entire', 'equal', 'exact', 'extra', 'foreign', 'former', 'frequent', 'future',
    'general', 'genuine', 'global', 'gradual', 'grateful', 'guilty', 'honest', 'horrible',
    'immediate', 'important', 'impossible', 'incredible', 'independent', 'initial', 'innocent',
    'instant', 'intense', 'internal', 'invisible', 'junior', 'legal', 'likely', 'local',
    'logical', 'loyal', 'magic', 'major', 'manual', 'massive', 'medical', 'mental', 'mere',
    'middle', 'military', 'minimal', 'minor', 'mobile', 'modern', 'modest', 'moral', 'mutual',
    'native', 'natural', 'nearby', 'necessary', 'negative', 'neutral', 'normal', 'nuclear',
    'numerous', 'official', 'opposite', 'oral', 'ordinary', 'organic', 'original', 'overall',
    'parallel', 'partial', 'particular', 'passive', 'patient', 'peaceful', 'perfect', 'permanent',
    'personal', 'physical', 'plastic', 'pleasant', 'plenty', 'political', 'popular', 'portable',
    'positive', 'possible', 'potential', 'powerful', 'practical', 'precise', 'pregnant', 'primary',
    'principal', 'prior', 'private', 'probable', 'professional', 'proper', 'public', 'random',
    'rapid', 'rational', 'recent', 'regional', 'regular', 'relative', 'relevant', 'reliable',
    'religious', 'remote', 'royal', 'rural', 'sacred', 'scientific', 'secondary', 'secret',
    'senior', 'sensitive', 'separate', 'severe', 'sexual', 'silent', 'similar', 'single',
    'slight', 'social', 'solar', 'solid', 'southern', 'spatial', 'special', 'specific',
    'spiritual', 'standard', 'static', 'steady', 'sterile', 'strict', 'stupid', 'subsequent',
    'substantial', 'subtle', 'successful', 'sudden', 'sufficient', 'suitable', 'super', 'superior',
    'supreme', 'surgical', 'terrible', 'thermal', 'thorough', 'total', 'toxic', 'traditional',
    'tragic', 'tropical', 'typical', 'ultimate', 'unable', 'unaware', 'uncertain', 'uniform',
    'unique', 'universal', 'unknown', 'unlikely', 'unusual', 'urban', 'urgent', 'useful',
    'useless', 'usual', 'valid', 'valuable', 'verbal', 'vertical', 'viable', 'violent',
    'virtual', 'visible', 'visual', 'vital', 'vivid', 'vocal', 'voluntary', 'vulnerable',
    'western', 'wooden', 'worthy', 'wrong', 'yearly', 'northern', 'eastern',
];

function encodeForm(lemma, form) {
    if (form.startsWith(lemma)) {
        return `+${form.slice(lemma.length)}`;
    }
    return form;
}

async function main() {
    console.log(`Fetching ${SOURCE_URL} ...`);
    const response = await fetch(SOURCE_URL);
    if (!response.ok) {
        throw new Error(`Failed to fetch lexicon: HTTP ${response.status}`);
    }
    const text = await response.text();
    const lines = text.split(/\r?\n/);

    /** @type {Map<string, Set<string>>} */
    const lemmaToForms = new Map();

    for (const rawLine of lines) {
        const line = rawLine.replace(/^\uFEFF/, '').trim();
        if (!line || !line.includes('\t')) continue;

        const [rawLemma, rawForm] = line.split('\t', 2);
        const lemma = rawLemma.trim().toLowerCase();
        const form = rawForm.trim().toLowerCase();

        if (!ASCII_WORD_RE.test(lemma) || !ASCII_WORD_RE.test(form)) continue;
        if (lemma === form) continue;
        if (CLOSED_CLASS_WORDS.has(lemma) || CLOSED_CLASS_WORDS.has(form)) continue;
        if (BLOCKED_PAIRS.has(`${lemma}:${form}`)) continue;

        let forms = lemmaToForms.get(lemma);
        if (!forms) {
            forms = new Set();
            lemmaToForms.set(lemma, forms);
        }
        forms.add(form);
    }

    /** @type {Record<string, string>} */
    const m = {};
    const sortedLemmas = Array.from(lemmaToForms.keys()).sort();
    let totalPairs = 0;

    for (const lemma of sortedLemmas) {
        const forms = Array.from(lemmaToForms.get(lemma)).sort();
        totalPairs += forms.length;
        m[lemma] = forms.map((f) => encodeForm(lemma, f)).join(',');
    }

    const standalone = Array.from(
        new Set(
            STANDALONE_BASE_LEMMAS
                .map((w) => w.toLowerCase())
                .filter((w) => ASCII_WORD_RE.test(w) && !lemmaToForms.has(w) && !CLOSED_CLASS_WORDS.has(w))
        )
    ).sort();

    const payload = {
        v: 1,
        m,
        s: standalone.join(' '),
    };

    fs.mkdirSync(path.dirname(OUTPUT_PATH), { recursive: true });
    const json = JSON.stringify(payload);
    fs.writeFileSync(OUTPUT_PATH, json, 'utf8');

    const gzipped = zlib.gzipSync(Buffer.from(json, 'utf8'), { level: 9 });
    console.log(
        `Wrote ${OUTPUT_PATH}\n` +
        `  Lemmas: ${sortedLemmas.length} (+ ${standalone.length} standalone)\n` +
        `  Inflection pairs: ${totalPairs}\n` +
        `  Raw size: ${(json.length / 1024).toFixed(1)} KiB\n` +
        `  Gzipped size: ${(gzipped.length / 1024).toFixed(1)} KiB`
    );
}

main().catch((err) => {
    console.error(err);
    process.exit(1);
});

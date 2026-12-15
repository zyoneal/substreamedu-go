import { useEffect, useState } from 'react';

export interface RawEnglishLexicon {
    v: number;
    /** lemma -> comma-separated inflected forms ("+suffix" when prefixed by lemma) */
    m: Record<string, string>;
    /** space-separated standalone known base lemmas */
    s?: string;
}

/**
 * Non-inflecting closed-class English function words (pronouns, articles,
 * prepositions, conjunctions, particles, cardinal numerals).
 * These must ONLY match exact tokens — never via morphological/inflectional rules.
 */
export const CLOSED_CLASS_WORDS: ReadonlySet<string> = new Set([
    // Pronouns & possessives
    'i', 'me', 'my', 'mine', 'myself',
    'you', 'your', 'yours', 'yourself', 'yourselves',
    'he', 'him', 'his', 'himself',
    'she', 'her', 'hers', 'herself',
    'it', 'its', 'itself',
    'we', 'us', 'our', 'ours', 'ourselves',
    'they', 'them', 'their', 'theirs', 'themselves',
    'who', 'whom', 'whose', 'which', 'what', 'whoever', 'whatever', 'whichever',
    'this', 'that', 'these', 'those',
    // Articles & determiners
    'a', 'an', 'the', 'all', 'any', 'both', 'each', 'every', 'either', 'neither',
    'some', 'such', 'no', 'none', 'another', 'other', 'same', 'own',
    // Prepositions & particles
    'at', 'by', 'for', 'from', 'in', 'into', 'of', 'off', 'on', 'onto', 'out',
    'over', 'per', 'to', 'under', 'up', 'upon', 'with', 'within', 'without',
    'about', 'above', 'across', 'after', 'against', 'along', 'among', 'around',
    'before', 'behind', 'below', 'beneath', 'beside', 'between', 'beyond',
    'during', 'except', 'through', 'throughout', 'toward', 'towards', 'until', 'via',
    // Conjunctions & discourse adverbs
    'and', 'but', 'or', 'nor', 'so', 'yet', 'as', 'if', 'than', 'then',
    'because', 'although', 'though', 'unless', 'while', 'whereas', 'whether', 'since',
    'not', 'only', 'just', 'very', 'too', 'also', 'even', 'ever', 'never',
    'always', 'often', 'still', 'already', 'again', 'now', 'here', 'there',
    'when', 'where', 'why', 'how', 'yes', 'yeah', 'nope', 'okay', 'hey',
    // Basic numerals
    'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
]);

let lexiconLoaded = false;
let loadPromise: Promise<void> | null = null;
let knownLemmas: Set<string> = new Set();
let inflectionToLemmas: Map<string, string[]> = new Map();
let lemmaToForms: Map<string, string[]> = new Map();
const readyListeners = new Set<() => void>();

/**
 * Synchronously hydrates the in-memory lexicon maps from a parsed RawEnglishLexicon payload.
 */
export function loadEnglishLexiconFromData(raw: RawEnglishLexicon): void {
    const nextKnown = new Set<string>();
    const nextInflectionToLemmas = new Map<string, string[]>();
    const nextLemmaToForms = new Map<string, string[]>();

    const entries = Object.entries(raw.m);
    for (let i = 0; i < entries.length; i++) {
        const [lemma, encodedForms] = entries[i];
        if (!lemma || CLOSED_CLASS_WORDS.has(lemma)) continue;
        nextKnown.add(lemma);

        if (!encodedForms) continue;
        const parts = encodedForms.split(',');
        const decodedForms: string[] = [];

        for (let j = 0; j < parts.length; j++) {
            const part = parts[j];
            if (!part) continue;
            const form = part[0] === '+' ? `${lemma}${part.slice(1)}` : part;
            if (!form || form === lemma || CLOSED_CLASS_WORDS.has(form)) continue;
            decodedForms.push(form);

            let list = nextInflectionToLemmas.get(form);
            if (!list) {
                list = [lemma];
                nextInflectionToLemmas.set(form, list);
            } else if (!list.includes(lemma)) {
                list.push(lemma);
            }
        }

        if (decodedForms.length > 0) {
            nextLemmaToForms.set(lemma, decodedForms);
        }
    }

    if (raw.s) {
        const standalone = raw.s.split(' ');
        for (let i = 0; i < standalone.length; i++) {
            const w = standalone[i];
            if (w && !CLOSED_CLASS_WORDS.has(w)) {
                nextKnown.add(w);
            }
        }
    }

    knownLemmas = nextKnown;
    inflectionToLemmas = nextInflectionToLemmas;
    lemmaToForms = nextLemmaToForms;
    lexiconLoaded = true;

    readyListeners.forEach((listener) => {
        try {
            listener();
        } catch {
            // Listener errors must never break lexicon hydration
        }
    });
}

/**
 * Resets lexicon state (test utility only).
 */
export function resetEnglishLexiconForTests(): void {
    lexiconLoaded = false;
    loadPromise = null;
    knownLemmas = new Set();
    inflectionToLemmas = new Map();
    lemmaToForms = new Map();
}

export function isEnglishLexiconLoaded(): boolean {
    return lexiconLoaded;
}

/**
 * Lazily loads `enLexicon.json` in a dedicated Webpack chunk (zero main-bundle impact).
 * Safe to call multiple times; concurrent callers share a single promise.
 */
export function preloadEnglishLexicon(): Promise<void> {
    if (lexiconLoaded) return Promise.resolve();
    if (loadPromise) return loadPromise;

    loadPromise = import(/* webpackChunkName: "en-lexicon" */ './data/enLexicon.json')
        .then((mod) => {
            const payload = (mod.default || mod) as RawEnglishLexicon;
            if (payload && payload.m) {
                loadEnglishLexiconFromData(payload);
            }
        })
        .catch(() => {
            // Allow retry on transient network failure; fallback heuristics remain active
            loadPromise = null;
        });

    return loadPromise;
}

export function subscribeLexiconReady(listener: () => void): () => void {
    if (lexiconLoaded) {
        return () => {};
    }
    readyListeners.add(listener);
    return () => {
        readyListeners.delete(listener);
    };
}

/**
 * React hook that triggers lazy loading of the English inflection lexicon on mount
 * and returns `true` once hydrated so memoized highlights can refresh seamlessly.
 */
export function useEnglishLexicon(): boolean {
    const [ready, setReady] = useState<boolean>(() => isEnglishLexiconLoaded());

    useEffect(() => {
        if (isEnglishLexiconLoaded()) {
            setReady(true);
            return;
        }
        const unsubscribe = subscribeLexiconReady(() => setReady(true));
        void preloadEnglishLexicon();
        return unsubscribe;
    }, []);

    return ready;
}

/**
 * Looks up canonical lemma(s) for a lowercase ASCII word in the loaded lexicon.
 * Returns `null` when the lexicon is not yet loaded or the word is OOV (out of vocabulary).
 */
export function lookupLexiconLemmas(lowerWord: string): readonly string[] | null {
    if (!lexiconLoaded) return null;

    const inflectedLemmas = inflectionToLemmas.get(lowerWord);
    const isBase = knownLemmas.has(lowerWord);

    if (!inflectedLemmas && !isBase) {
        return null;
    }
    if (inflectedLemmas && !isBase) {
        return inflectedLemmas;
    }
    if (!inflectedLemmas && isBase) {
        return [lowerWord];
    }
    // Dual-role word (e.g. "saw" is both a base lemma and past tense of "see")
    return inflectedLemmas!.includes(lowerWord)
        ? inflectedLemmas!
        : [lowerWord, ...inflectedLemmas!];
}

/**
 * Returns all known inflected forms for a base lemma (if loaded), or undefined.
 */
export function lookupLexiconForms(lemma: string): readonly string[] | undefined {
    if (!lexiconLoaded) return undefined;
    return lemmaToForms.get(lemma);
}

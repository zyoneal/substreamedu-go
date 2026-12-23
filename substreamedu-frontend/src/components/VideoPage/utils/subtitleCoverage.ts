import { CLOSED_CLASS_WORDS, lookupLexiconLemmas } from '../../../utils/englishLexicon';
import { getCanonicalLemmas } from '../../../utils/englishMorphology';
import { getSrsTier } from '../../../utils/srsStatusUtils';

export interface CoverageItem {
    highlightedText: string;
    status?: string;
    cardType?: number;
    repetitionLevel?: number;
}

export type CoverageCue = { text: string; startTimeMs: number };
type Phrase = { text: string; start: number; count: number };

const normalize = (text: string) => text.toLowerCase().replace(/[’‘]/g, "'").trim().replace(/\s+/g, ' ');
const word = /^[a-z]+(?:'[a-z]+)*$/;
const isContent = (token: string) => !CLOSED_CLASS_WORDS.has(token) &&
    !/^(am|is|are|was|were|be|been|being|do|does|did|have|has|had|can|will|could|would|should|may|might|must)$/.test(token);

// Track names are not reliable for local SRT files. Reject obvious non-English samples.
export function looksEnglish(cues: CoverageCue[]) {
    const sample = normalize(cues.slice(0, 40).map(c => c.text).join(' '));
    const tokens = sample.match(new RegExp("\\p{L}+(?:'\\p{L}+)*", 'gu')) || [];
    const matches = tokens.filter(t => word.test(t) &&
        (CLOSED_CLASS_WORDS.has(t) || lookupLexiconLemmas(t.split("'")[0])));
    return !tokens.length || matches.length >= tokens.length * 0.45;
}

export function analyzeCoverage(cues: CoverageCue[], items: CoverageItem[]) {
    const forms = new Map<string, string>();
    const lemma = (token: string) => {
        if (!forms.has(token)) forms.set(token, getCanonicalLemmas(token)[0] || token);
        return forms.get(token)!;
    };
    const saved = new Map<string, 'mastered' | 'learning'>();
    const masteredPhrases = new Set<string>();
    for (const item of items) {
        if (item.cardType === 1 || !item.highlightedText) continue;
        const text = normalize(item.highlightedText);
        const mastered = getSrsTier(item.status, item.repetitionLevel) === 'mastered';
        if (word.test(text)) {
            const key = lemma(text);
            if (!saved.has(key) || mastered) saved.set(key, mastered ? 'mastered' : 'learning');
        } else if (mastered) masteredPhrases.add(text);
    }

    const counts = { mastered: 0, learning: 0, other: 0, total: 0 };
    const seen = new Set<string>();
    const unique = new Set<string>();
    const candidates = new Map<string, Phrase>();
    for (const cue of cues) {
        const line = normalize(cue.text);
        const key = cue.startTimeMs + ':' + line;
        if (seen.has(key)) continue;
        seen.add(key);
        const window: string[] = [];
        for (const token of line.match(new RegExp("[\\p{L}\\d']+|[^\\s\\p{L}\\d']", 'gu')) || []) {
            if (!word.test(token)) {
                window.length = 0;
                continue;
            }
            const base = lemma(token);
            unique.add(base);
            counts[saved.get(base) || 'other']++;
            counts.total++;
            window.push(token);
            if (window.length > 4) window.shift();
            if (!Number.isFinite(cue.startTimeMs)) continue;
            for (let n = 2; n <= window.length; n++) {
                const group = window.slice(-n);
                if (!group.some(isContent) || group.every(t => saved.get(lemma(t)) === 'mastered')) continue;
                const text = group.join(' ');
                if (masteredPhrases.has(text)) continue;
                const existing = candidates.get(text);
                if (existing) existing.count++;
                else candidates.set(text, { text, count: 1, start: cue.startTimeMs / 1000 });
            }
        }
    }

    const phrases: Phrase[] = [];
    const frequent = Array.from(candidates.values()).filter(p => p.count >= 2)
        .sort((a, b) => b.count - a.count || b.text.split(' ').length - a.text.split(' ').length || a.start - b.start);
    for (const phrase of frequent) {
        if (phrases.some(p => (' ' + p.text + ' ').includes(' ' + phrase.text + ' ') ||
            (' ' + phrase.text + ' ').includes(' ' + p.text + ' '))) continue;
        phrases.push(phrase);
        if (phrases.length === 10) break;
    }
    return { ...counts, unique: unique.size, phrases, hasWords: saved.size > 0 };
}

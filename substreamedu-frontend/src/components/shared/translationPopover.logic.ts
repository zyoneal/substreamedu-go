import type { TranslationProdResponse } from '../../services/SubtitleService';
import type { TranslationOption } from '../VideoPage/types';

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** "бег (спорт)" becomes a translation and a note about it. The translation itself goes first, so that one can return to it. */
export function meaningOptions(primary: string | null, meanings: string[] | null | undefined): TranslationOption[] {
    const options: TranslationOption[] = primary?.trim() ? [{ text: primary.trim(), isPrimary: true, source: 'primary' }] : [];
    (meanings ?? []).forEach(meaning => {
        const [, text = '', note] = meaning?.match(/^([^(]+)(?:\((.*)\))?$/) ?? [];
        const clean = text.trim() || meaning?.trim();
        if (clean && !options.some(option => same(option.text, clean))) {
            options.push({ text: clean, definition: note?.trim() || undefined, source: 'also' });
        }
    });
    return options;
}

/** Keep a snapshot of every meaning from this lookup, including the original.
 * A synonym can reuse its definition and picture. A different sense cannot. */
export function translationChoices(answer: TranslationProdResponse, includeSynonyms = false): TranslationOption[] {
    const options: TranslationOption[] = [];
    const add = (option: TranslationOption) => {
        const text = option.text?.trim();
        if (text && !options.some(o => same(o.text, text))) options.push({ ...option, text });
    };
    const primary = { definition: answer.definition, imageUrl: answer.imageUrl };
    add({ ...primary, text: answer.translation, source: 'primary', isPrimary: true,
        register: answer.register || answer.style, usageNote: answer.usage_note });
    for (const sense of answer.senses ?? []) {
        add({ text: sense.text, definition: sense.definition, imageUrl: sense.imageUrl, source: 'also' });
    }
    if (includeSynonyms) {
        for (const alt of answer.alternatives ?? []) {
            add({ ...primary, text: alt.text, register: alt.register, usageNote: alt.usage_note, source: 'alternative' });
        }
    }
    // Older services send only a translated label in parentheses.
    const legacy = answer.other_meanings?.filter(label => label && !options.some(o => same(o.text, label)));
    for (const other of meaningOptions(null, legacy)) add(other);
    return options;
}

export function selectedMeaning(option: TranslationOption) {
    return {
        translation: option.text,
        definition: option.definition || null,
        imageUrl: option.imageUrl || null,
        usageNote: option.usageNote || null,
        register: option.register || null,
    };
}

/** Phrases to translate instead of the chosen words: the longest one of this sentence, then the common ones. */
export function phraseHints(selected: string, sentence: string | null | undefined, recommended: string[] | null, chunks: string[] | null): string[] {
    const line = sentence?.toLowerCase() ?? '';
    const [best] = (recommended ?? []).filter(phrase => line.includes(phrase.toLowerCase())).sort((a, b) => b.length - a.length);
    return [...(best ? [best] : []), ...(chunks ?? [])]
        .filter((phrase, index, all) => phrase.trim() && !same(phrase, selected) && all.findIndex(other => same(other, phrase)) === index)
        .slice(0, 4);
}

export type Outcome = 'translated' | 'failed' | 'limit' | 'guest';

/** A visitor without an account has used up the translations of the day. */
export const GUEST_LIMIT = 'Daily guest limit reached. Sign in to continue.';

/** What a page puts in the place of the translation that did not come. */
export function failureText(error: unknown): string {
    const { message, response } = (error ?? {}) as { message?: string; response?: { status?: number; data?: { code?: string } } };
    if (response?.data?.code === 'guest_quota_exceeded') return GUEST_LIMIT;
    return response?.status === 404 || message?.includes('No value present')
        ? 'Try selecting a nearby phrase — we could not translate the selected word.'
        : 'Error fetching translation.';
}

/** The server and the pages report a failure in the place of the translation. */
export function outcomeOf(translation: string | null, failures: string[]): Outcome {
    if (translation?.startsWith('You have reached')) return 'limit';
    if (translation === GUEST_LIMIT) return 'guest';
    const failed = translation?.includes('could not translate') || translation?.includes('Error fetching translation');
    return failed || (translation && failures.includes(translation)) ? 'failed' : 'translated';
}

/**
 * Shows as many parts as fit, beginning with `from`, so that nobody scrolls a translation. Returns where the next page begins,
 * or null when nothing is left. The button to another page takes its place too, so it is shown before the rest is measured.
 */
export function fitParts(sheet: HTMLElement, parts: HTMLElement[], more: HTMLElement, from: number, isFirst: boolean): number | null {
    parts.forEach((part, index) => { part.hidden = index < from; });
    more.hidden = isFirst;
    let end = parts.length;
    // The first page may show the word alone; any other one has to show something new.
    const least = isFirst ? 0 : from + 1;
    let next: number | null = null;
    while (end > least && sheet.scrollHeight > sheet.clientHeight + 1) {
        end -= 1;
        // An empty part, such as a word without saved examples, is not worth a button.
        if (parts[end].childElementCount) {
            more.hidden = false;
            next = end;
        }
        parts[end].hidden = true;
    }
    return next;
}

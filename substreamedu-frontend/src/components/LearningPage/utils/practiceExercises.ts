import type { PracticeExercise } from '../../../services/DictionaryService';
import { decodeHtmlEntities } from './storyHighlightUtils';

export interface PracticeWord {
    word: string;
    translation?: string;
    definition?: string;
    context?: string;
}

const OPTIONS = 4;
const SPARE_WORDS = ['consider', 'resolve', 'approach', 'maintain', 'indicate', 'evaluate'];
const SPARE_PHRASES = ['take over', 'look after', 'run into', 'set up', 'stand by', 'figure out'];
const plain = (text: string) => text.trim().toLowerCase();
const lengthOf = (text: string) => text.trim().split(/\s+/).length;

function shuffle<T>(items: readonly T[]): T[] {
    const result = [...items];
    for (let i = result.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
}

function unique(options: readonly string[]) {
    const seen = new Set<string>();
    return options.filter(option => {
        const key = plain(option);
        return Boolean(key) && !seen.has(key) && Boolean(seen.add(key));
    });
}

export const readWords = (words: readonly PracticeWord[]): PracticeWord[] => words.map(item => ({
    word: decodeHtmlEntities(item.word).trim(),
    translation: decodeHtmlEntities(item.translation || '').trim(),
    definition: decodeHtmlEntities(item.definition || '').trim(),
    context: decodeHtmlEntities(item.context || '').trim(),
}));

/** Exercises made at once from the cards; the server's better ones replace them when they arrive. */
export function localExercises(words: readonly PracticeWord[]): PracticeExercise[] {
    return words.map(({ word, translation, definition, context = '' }, index) => {
        const at = plain(word) ? context.toLowerCase().indexOf(plain(word)) : -1;
        const before = at >= 0 ? context.slice(0, at) : 'She decided to ';
        const after = at >= 0 ? context.slice(at + word.length) : ' before making a final choice.';
        // Words of the same length first, so the answer does not stand out.
        const others = words.map(other => other.word).filter(other => plain(other) !== plain(word));
        const alike = others.filter(other => lengthOf(other) === lengthOf(word));
        const rest = others.filter(other => lengthOf(other) !== lengthOf(word));
        const spare = lengthOf(word) > 1 ? SPARE_PHRASES : SPARE_WORDS;
        return {
            id: `ex_${index + 1}`,
            type: 'gap_fill',
            target_word: word,
            prompt: `${before}______${after}`,
            sentence_before: before,
            sentence_after: after,
            hint: translation || definition || 'Target word',
            options: shuffle(unique([word, ...alike, ...rest, ...spare]).slice(0, OPTIONS)),
            accepted_answers: [word],
            explanation: definition || '',
        };
    });
}

/** Takes the server's exercises for the words that are not reached yet; `from` is the first of them. */
export function mergeExercises(current: readonly PracticeExercise[], fromServer: readonly PracticeExercise[], from: number) {
    const byWord = new Map(fromServer.map(exercise => [plain(exercise.target_word), exercise]));
    return current.map((exercise, index) => {
        const better = byWord.get(plain(exercise.target_word));
        if (!better || index < from) return exercise;
        const options = unique(better.options || []);
        const hasTarget = options.some(option => plain(option) === plain(better.target_word));
        return { ...better, options: shuffle(hasTarget ? options : [better.target_word, ...options.slice(0, OPTIONS - 1)]) };
    });
}

/** A part of the answer is not an answer. */
export function isAccepted(answer: string, exercise: PracticeExercise) {
    const given = plain(answer);
    return [exercise.target_word, ...(exercise.accepted_answers || [])].some(accepted => Boolean(plain(accepted)) && given.includes(plain(accepted)));
}

/** The sentence around the gap; some exercises only have the whole prompt. */
export function aroundGap({ sentence_before, sentence_after, prompt }: PracticeExercise): [string, string] {
    if (sentence_before || sentence_after) return [sentence_before || '', sentence_after || ''];
    const [before, ...after] = (prompt || '').split(/_{2,}/);
    return [before, after.join(' ')];
}

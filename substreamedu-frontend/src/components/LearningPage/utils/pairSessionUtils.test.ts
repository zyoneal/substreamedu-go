import {
    selectCardPair,
    detectTargetWordInSentence,
    formatCardMeaning,
} from './pairSessionUtils';
import type { DictionaryItem } from '../hooks/useFlashcardsSession';

const makeCard = (id: number, word: string, cardType = 0): DictionaryItem => ({
    id,
    resourceName: 'Movie 1',
    highlightedText: word,
    translatedText: `trans-${word}`,
    context: `Context for ${word}`,
    note: '',
    definition: `def-${word}`,
    imageUrl: null,
    transcription: '',
    repetitionLevel: 0,
    interval: 0,
    easeFactor: 2.5,
    nextRepetitionDate: '2026-12-04',
    cardType,
});

describe('pairSessionUtils', () => {
    describe('selectCardPair', () => {
        it('returns two cards with distinct target words, skipping duplicate Recognition/Production siblings', () => {
            const queue = [
                makeCard(1, 'figurine', 0),
                makeCard(2, 'Figurine', 1), // same word, different cardType
                makeCard(3, 'serendipity', 0),
            ];

            const pair = selectCardPair(queue, 0);
            expect(pair.map((c) => c.id)).toEqual([1, 3]);
        });

        it('falls back to a single card when only one distinct word remains', () => {
            const queue = [
                makeCard(1, 'figurine', 0),
                makeCard(2, 'figurine', 1),
            ];

            const pair = selectCardPair(queue, 0);
            expect(pair.map((c) => c.id)).toEqual([1]);
        });

        it('wraps around when currentIndex is at the end of the queue', () => {
            const queue = [
                makeCard(1, 'tenure', 0),
                makeCard(2, 'serendipity', 0),
            ];

            const pair = selectCardPair(queue, 1);
            expect(pair.map((c) => c.id)).toEqual([2, 1]);
        });

        it('returns empty array on empty queue', () => {
            expect(selectCardPair([], 0)).toEqual([]);
        });
    });

    describe('detectTargetWordInSentence', () => {
        it('detects exact words, plurals, past tense, and multi-word phrases', () => {
            expect(detectTargetWordInSentence('I bought two ceramic figurines.', 'figurine')).toBe(true);
            expect(detectTargetWordInSentence('She carried the heavy bag.', 'carry')).toBe(true);
            expect(detectTargetWordInSentence('They decided to burn the midnight oil.', 'burn the midnight oil')).toBe(true);
        });

        it('accepts inflected words inside a phrase, in order and side by side', () => {
            expect(detectTargetWordInSentence('She never gives up.', 'give up')).toBe(true);
            expect(detectTargetWordInSentence('I am looking forward to it!', 'look forward to')).toBe(true);
            expect(detectTargetWordInSentence('Up they give.', 'give up')).toBe(false);
            expect(detectTargetWordInSentence('Give it to me when you wake up.', 'give up')).toBe(false);
            expect(detectTargetWordInSentence('Give', 'give up')).toBe(false);
        });

        it('returns false when the word is absent', () => {
            expect(detectTargetWordInSentence('I bought a wooden statue.', 'figurine')).toBe(false);
            expect(detectTargetWordInSentence('', 'figurine')).toBe(false);
        });
    });

    describe('formatCardMeaning', () => {
        it('combines distinct definition and translation', () => {
            expect(
                formatCardMeaning({
                    definition: 'small statue or model',
                    translatedText: 'фигурка',
                })
            ).toBe('small statue or model (фигурка)');
        });

        it('avoids repeating identical values', () => {
            expect(
                formatCardMeaning({
                    definition: 'фигурка',
                    translatedText: 'фигурка',
                })
            ).toBe('фигурка');
        });
    });
});

import {
    getExtendedSubtitleContext,
    findSentenceForSubtitle,
    calculatePopoverPosition,
} from './subtitleTranslationUtils';

describe('subtitleTranslationUtils', () => {
    describe('getExtendedSubtitleContext', () => {
        const mockSubtitles = [
            { text: 'First line of dialogue.' },
            { text: 'Second line with more context.' },
            { text: 'Third concluding line.' },
        ];

        it('uses the neighbours of the selected occurrence of a repeated line', () => {
            const cues = [
                { text: 'Wait!', startTimeMs: 0 }, { text: 'Goodbye.', startTimeMs: 2000 },
                { text: 'Come here.', startTimeMs: 82000 }, { text: 'Wait!', startTimeMs: 83000 },
            ];
            expect(getExtendedSubtitleContext(cues, 'Wait!', 83000)).toBe('Come here. Wait!');
        });

        it('returns combined previous, current, and next subtitles', () => {
            const result = getExtendedSubtitleContext(mockSubtitles, 'Second line with more context.');
            expect(result).toContain('First line of dialogue.');
            expect(result).toContain('Second line with more context.');
            expect(result).toContain('Third concluding line.');
        });

        it('handles boundary cases cleanly (first and last subtitles)', () => {
            const firstResult = getExtendedSubtitleContext(mockSubtitles, 'First line of dialogue.');
            expect(firstResult).toBe('First line of dialogue. Second line with more context.');

            const lastResult = getExtendedSubtitleContext(mockSubtitles, 'Third concluding line.');
            expect(lastResult).toBe('Second line with more context. Third concluding line.');
        });

        it('falls back to currentSubtitle when list is empty or null', () => {
            expect(getExtendedSubtitleContext(null, 'Single text')).toBe('Single text');
            expect(getExtendedSubtitleContext([], 'Single text')).toBe('Single text');
        });
    });

    describe('findSentenceForSubtitle', () => {
        const mockSubtitles = [
            { text: 'We need to move quickly.' },
            { text: 'The bridge is collapsing soon!' },
            { text: 'Follow me right now.' },
        ];

        it('extracts sentence with terminating punctuation', () => {
            const sentence = findSentenceForSubtitle('bridge', 'The bridge is collapsing soon!', mockSubtitles);
            expect(sentence).toBe('The bridge is collapsing soon!');
        });

        it('uses the verb in this cue when an adjacent cue contains the noun', () => {
            const cues = [{ text: 'Their love was real.' }, { text: 'She loved him.' }];
            expect(findSentenceForSubtitle('love', cues[1].text, cues)).toBe('She loved him.');
        });

        it('keeps the whole sentence of the selected occurrence when it runs over several cues', () => {
            const cues = [
                { text: 'Real love hurts. I knew that', startTimeMs: 0 },
                { text: 'she loved him and', startTimeMs: 2000 },
                { text: 'he loved her. Then it ended.', startTimeMs: 4000 },
            ];
            expect(findSentenceForSubtitle('love', cues[1].text, cues, 2000, 4)).toBe('I knew that she loved him and he loved her.');
            expect(findSentenceForSubtitle('loved him', cues[1].text, cues, 2000, 4)).toBe('I knew that she loved him and he loved her.');
        });

        it('extracts sentence across adjacent subtitle boundaries', () => {
            const sentence = findSentenceForSubtitle('move', 'The bridge is collapsing soon!', mockSubtitles);
            expect(sentence).toBe('We need to move quickly.');
        });

        it('returns null if selected text or currentSubtitle is missing', () => {
            expect(findSentenceForSubtitle(null, 'hello', mockSubtitles)).toBeNull();
            expect(findSentenceForSubtitle('hello', null, mockSubtitles)).toBeNull();
        });
    });

    describe('calculatePopoverPosition', () => {
        it('returns null if rect width is 0 or range is invalid', () => {
            const mockRange = {
                getBoundingClientRect: jest.fn().mockReturnValue({ width: 0, height: 0 }),
                commonAncestorContainer: document.createElement('div'),
            } as unknown as Range;

            expect(calculatePopoverPosition(mockRange)).toBeNull();
        });

        it('calculates position centered over rect bounded by viewport', () => {
            const mockRange = {
                getBoundingClientRect: jest.fn().mockReturnValue({
                    left: 200,
                    top: 400,
                    bottom: 420,
                    width: 50,
                    height: 20,
                }),
                commonAncestorContainer: document.createElement('div'),
            } as unknown as Range;

            const pos = calculatePopoverPosition(mockRange);
            expect(pos).not.toBeNull();
            expect(pos?.x).toBe(225); // 200 + 50/2
            expect(pos?.y).toBeDefined();
        });
    });
});

import * as morphology from '../../../utils/englishMorphology';
import { render } from '@testing-library/react';
import {
    formatSubtitleForDisplay,
    findPhraseMatch,
    findWordMatch,
    renderHighlightedSubtitle,
} from './subtitleHighlightUtils';
import { DictionaryItem } from '../types';

describe('subtitleHighlightUtils', () => {
    describe('formatSubtitleForDisplay', () => {
        it('cleans ASS tags and hard breaks', () => {
            const raw = '{\\i1}Hello{\\i0}\\Nworld';
            expect(formatSubtitleForDisplay(raw)).toBe('Hello world');
        });

        it('preserves dialogue markers on newlines', () => {
            const dialogue = '- Hello there. - General Kenobi.';
            const result = formatSubtitleForDisplay(dialogue);
            expect(result).toContain('- Hello there.');
            expect(result).toContain('- General Kenobi.');
        });
    });

    describe('findPhraseMatch and findWordMatch', () => {
        it('finds word matches including common inflections', () => {
            const text = 'She is jumping very fast.';
            const match = findWordMatch(text, 'jump', 7);
            expect(match.found).toBe(true);
            expect(match.isValid).toBe(true);
        });

        it('finds multi-word phrases cleanly', () => {
            const text = 'Take into account the consequences.';
            const match = findPhraseMatch(text, 'take into account', 0);
            expect(match.found).toBe(true);
            expect(match.isValid).toBe(true);
        });
    });

    describe('renderHighlightedSubtitle', () => {
        const mockItems: DictionaryItem[] = [
            {
                id: 1,
                resourceName: 'test',
                highlightedText: 'apple',
                translatedText: 'яблоко',
                context: 'An apple a day.',
                definition: 'fruit',
            },
        ];

        it('wraps matching words in span with data attributes', () => {
            const node = renderHighlightedSubtitle('I ate an apple yesterday.', mockItems, 'testWord');
            const { container } = render(<>{node}</>);
            const span = container.querySelector('.testWord');
            expect(span).not.toBeNull();
            expect(span?.getAttribute('data-translation')).toBe('яблоко');
            expect(span?.textContent).toBe('apple');
        });

        it('softly underlines onboarding recommended words without breaking text', () => {
            const node = renderHighlightedSubtitle(
                'This is comprehensible input for learning.',
                [],
                undefined,
                ['comprehensible', 'input']
            );
            const { container } = render(<>{node}</>);
            const underlines = container.querySelectorAll('span');
            expect(underlines.length).toBeGreaterThan(0);
            expect(container.textContent).toContain('comprehensible');
            expect(container.textContent).toContain('input');
        });

        it('highlights CVC-doubled, silent-e, y-to-i, irregular, and inflected phrasal verb forms', () => {
            const items: DictionaryItem[] = [
                { id: 1, resourceName: 'test', highlightedText: 'stem', translatedText: 'виникати', context: '', definition: '' },
                { id: 2, resourceName: 'test', highlightedText: 'study', translatedText: 'вчити', context: '', definition: '' },
                { id: 3, resourceName: 'test', highlightedText: 'make', translatedText: 'робити', context: '', definition: '' },
                { id: 4, resourceName: 'test', highlightedText: 'go', translatedText: 'йти', context: '', definition: '' },
            ];
            const node = renderHighlightedSubtitle(
                'It stemmed from studies while making plans and she went home.',
                items,
                'testWord'
            );
            const { container } = render(<>{node}</>);
            const matched = Array.from(container.querySelectorAll('.testWord')).map(el => el.textContent);
            expect(matched).toEqual(['stem', 'studies', 'making', 'went']);
        });

        it('highlights inflected multi-word phrasal verbs cleanly', () => {
            const items: DictionaryItem[] = [
                { id: 1, resourceName: 'test', highlightedText: 'stem from', translatedText: 'походити з', context: '', definition: '' },
            ];
            const node = renderHighlightedSubtitle(
                'Her curiosity stemmed from early exposure.',
                items,
                'testWord'
            );
            const { container } = render(<>{node}</>);
            const span = container.querySelector('.testWord');
            expect(span?.textContent).toBe('stemmed from');
            expect(span?.getAttribute('data-translation')).toBe('походити з');
        });

        it('merges duplicate translations, prefers exact matches over inflections, and rejects derivational false matches', () => {
            const items: DictionaryItem[] = [
                { id: 1, resourceName: 'v1', highlightedText: 'look up', translatedText: 'искать', context: '', definition: '' },
                { id: 2, resourceName: 'v2', highlightedText: 'Look up,', translatedText: 'подними взгляд', context: '', definition: '' },
                { id: 3, resourceName: 'v3', highlightedText: 'looking up', translatedText: 'налаживаются', context: '', definition: '' },
                { id: 4, resourceName: 'v4', highlightedText: 'dispose', translatedText: 'избавляться', context: '', definition: '' },
                { id: 5, resourceName: 'v5', highlightedText: 'stem from', translatedText: 'походити з', context: '', definition: '' },
                { id: 6, resourceName: 'v6', highlightedText: 'stem', translatedText: 'стебель', context: '', definition: '' },
            ];
            const node = renderHighlightedSubtitle(
                'you look up — Sweet Disposition — things are looking up, stemmed from here.',
                items,
                'testWord'
            );
            const { container } = render(<>{node}</>);
            const spans = Array.from(container.querySelectorAll('.testWord'));
            expect(spans.map(el => [el.textContent, el.getAttribute('data-translation')])).toEqual([
                ['look up', 'искать, подними взгляд'],
                ['looking up', 'налаживаются'],
                ['stemmed from', 'походити з'],
            ]);
        });

        it('skips unrelated entries when matching a cue against a large dictionary', () => {
            const items = Array.from({ length: 1000 }, (_, id) => ({ ...mockItems[0], id, highlightedText: `unknown${id}` }));
            const scan = jest.spyOn(morphology, 'findWordMatch');
            try {
                const { container } = render(<>{renderHighlightedSubtitle('An apple.', [...items, ...mockItems])}</>);
                expect(container.querySelector('[data-translation]')).toHaveTextContent('apple');
                expect(scan.mock.calls.length).toBeLessThan(5);
            } finally {
                scan.mockRestore();
            }
        });

        it('returns null if text is empty', () => {
            expect(renderHighlightedSubtitle('', mockItems)).toBeNull();
        });
    });
});

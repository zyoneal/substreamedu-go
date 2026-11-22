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

        it('merges comma-separated translations across duplicate and inflected entries without polluting phrases', () => {
            const items: DictionaryItem[] = [
                { id: 1, resourceName: 'v1', highlightedText: 'run', translatedText: 'бежать', context: '', definition: '' },
                { id: 2, resourceName: 'v2', highlightedText: 'run,', translatedText: 'управлять', context: '', definition: '' },
                { id: 3, resourceName: 'v3', highlightedText: 'running', translatedText: 'бег', context: '', definition: '' },
                { id: 4, resourceName: 'v4', highlightedText: 'stem from', translatedText: 'походити з', context: '', definition: '' },
                { id: 5, resourceName: 'v5', highlightedText: 'stem', translatedText: 'стебель', context: '', definition: '' },
            ];
            const node = renderHighlightedSubtitle(
                'Let us run while issues stemmed from running.',
                items,
                'testWord'
            );
            const { container } = render(<>{node}</>);
            const spans = Array.from(container.querySelectorAll('.testWord'));
            expect(spans.map(el => [el.textContent, el.getAttribute('data-translation')])).toEqual([
                ['run', 'бежать, управлять, бег'],
                ['stemmed from', 'походити з'],
                ['running', 'бег, бежать, управлять'],
            ]);
        });

        it('returns null if text is empty', () => {
            expect(renderHighlightedSubtitle('', mockItems)).toBeNull();
        });
    });
});

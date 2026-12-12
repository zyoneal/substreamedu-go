import {
    buildLessonCardElements,
    buildWordCardElements,
    buildWordSetElements,
    computeNextInsertOrigin,
    serializeBoardScene,
} from './boardElements';
import type { AssignmentItem, WordSet, WordSetItem } from '../../services/GroupService';

describe('boardElements', () => {
    it('computeNextInsertOrigin returns default origin for empty or deleted-only scenes', () => {
        expect(computeNextInsertOrigin([])).toEqual({ x: 80, y: 80 });
        expect(
            computeNextInsertOrigin([{ id: '1', x: 500, y: 500, height: 100, isDeleted: true }])
        ).toEqual({ x: 80, y: 80 });
    });

    it('computeNextInsertOrigin places new elements below the lowest active element', () => {
        const origin = computeNextInsertOrigin([
            { id: '1', x: 120, y: 50, height: 100, isDeleted: false },
            { id: '2', x: 240, y: 200, height: 120, isDeleted: false },
        ]);
        expect(origin).toEqual({ x: 120, y: 384 });
    });

    it('serializeBoardScene strips deleted elements and ephemeral appState fields', () => {
        const serialized = serializeBoardScene(
            [
                { id: 'a', type: 'rectangle', isDeleted: false },
                { id: 'b', type: 'text', isDeleted: true },
            ],
            {
                viewBackgroundColor: '#ffffff',
                gridSize: 20,
                collaborators: new Map(),
                selectedElementIds: { a: true },
            },
            { f1: { id: 'f1' } }
        );
        expect(serialized.elements).toHaveLength(1);
        expect(serialized.elements[0].id).toBe('a');
        expect(serialized.appState).toEqual({
            viewBackgroundColor: '#ffffff',
            gridSize: 20,
        });
        expect(serialized.files).toEqual({ f1: { id: 'f1' } });
    });

    it('buildWordCardElements creates a grouped rectangle and text elements', () => {
        const item: WordSetItem = {
            id: 'w1',
            wordSetId: 'ws1',
            text: 'ubiquitous',
            translation: 'повсюдний',
            context: 'Smartphones are ubiquitous today.',
            definition: 'present everywhere',
            cefr: 'C1',
            position: 0,
        };
        const { elements, height } = buildWordCardElements(item, 100, 150);
        expect(height).toBeGreaterThanOrEqual(84);
        expect(elements[0].type).toBe('rectangle');
        expect(elements[1].type).toBe('text');
        expect(elements[1].text).toContain('ubiquitous');
        expect(elements[1].text).toContain('C1');
        expect(elements[2].text).toContain('повсюдний');
    });

    it('buildWordSetElements creates header plus cards for items', () => {
        const ws: WordSet = {
            id: 'ws1',
            groupId: 'g1',
            ownerId: 'u1',
            title: 'Travel Phrasal Verbs',
            createdAt: '2026-12-10T00:00:00Z',
            items: [
                {
                    id: '1',
                    wordSetId: 'ws1',
                    text: 'set off',
                    translation: 'вирушити',
                    context: '',
                    definition: '',
                    cefr: 'B1',
                    position: 0,
                },
                {
                    id: '2',
                    wordSetId: 'ws1',
                    text: 'check in',
                    translation: 'зареєструватись',
                    context: '',
                    definition: '',
                    cefr: 'A2',
                    position: 1,
                },
            ],
        };
        const elements = buildWordSetElements(ws, 80, 80);
        expect(elements[0].type).toBe('text');
        expect(elements[0].text).toContain('Travel Phrasal Verbs');
        const rects = elements.filter((el) => el.type === 'rectangle');
        expect(rects).toHaveLength(2);
    });

    it('buildLessonCardElements builds a structured lesson card', () => {
        const assignment: AssignmentItem = {
            id: 'a1',
            groupId: 'g1',
            lessonId: 'l1',
            shareToken: 'tok',
            title: 'Past Perfect in Movies',
            targetLevel: 'B2',
            mediaSource: 'YouTube',
            instructions: 'Watch the clip and answer 5 questions.',
            createdAt: '2026-12-10T00:00:00Z',
        };
        const elements = buildLessonCardElements(assignment, 100, 100);
        expect(elements[0].type).toBe('rectangle');
        expect(elements.some((el) => typeof el.text === 'string' && el.text.includes('Past Perfect in Movies'))).toBe(true);
        expect(elements.some((el) => typeof el.text === 'string' && el.text.includes('LESSON · B2'))).toBe(true);
    });
});

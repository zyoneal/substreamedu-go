import type { AssignmentItem, GroupBoardScene, WordSet, WordSetItem } from '../../services/GroupService';

export interface BoardElementLike {
    id: string;
    type: string;
    x: number;
    y: number;
    width: number;
    height: number;
    isDeleted?: boolean;
    [key: string]: unknown;
}

const makeId = (prefix: string): string => {
    const rand = Math.random().toString(36).slice(2, 10);
    const ts = Date.now().toString(36);
    return `${prefix}_${ts}_${rand}`;
};

const makeSeed = (): number => Math.floor(Math.random() * 2_000_000_000) + 1;

const BASE_ELEMENT_DEFAULTS = {
    angle: 0,
    fillStyle: 'solid',
    strokeWidth: 1.5,
    strokeStyle: 'solid',
    roughness: 1,
    opacity: 100,
    roundness: { type: 3 },
    version: 1,
    versionNonce: 1,
    isDeleted: false,
    boundElements: null,
    updated: 1,
    link: null,
    locked: false,
};

const wrapLines = (text: string, maxChars: number): string[] => {
    const clean = text.trim().replace(/\s+/g, ' ');
    if (!clean) return [];
    const words = clean.split(' ');
    const lines: string[] = [];
    let current = '';
    for (const word of words) {
        if (!current) {
            current = word;
        } else if (current.length + 1 + word.length <= maxChars) {
            current = `${current} ${word}`;
        } else {
            lines.push(current);
            current = word;
        }
    }
    if (current) lines.push(current);
    return lines;
};

const createRectangleElement = (
    x: number,
    y: number,
    width: number,
    height: number,
    groupId: string,
    strokeColor: string,
    backgroundColor: string
): BoardElementLike => ({
    ...BASE_ELEMENT_DEFAULTS,
    id: makeId('rect'),
    type: 'rectangle',
    x,
    y,
    width,
    height,
    strokeColor,
    backgroundColor,
    groupIds: [groupId],
    frameId: null,
    seed: makeSeed(),
    versionNonce: makeSeed(),
    updated: Date.now(),
});

const createTextElement = (
    x: number,
    y: number,
    text: string,
    fontSize: number,
    groupId: string,
    strokeColor: string,
    width: number
): BoardElementLike => {
    const lineCount = Math.max(1, text.split('\n').length);
    const lineHeight = 1.3;
    const height = Math.ceil(lineCount * fontSize * lineHeight);
    return {
        ...BASE_ELEMENT_DEFAULTS,
        id: makeId('text'),
        type: 'text',
        x,
        y,
        width,
        height,
        strokeColor,
        backgroundColor: 'transparent',
        groupIds: [groupId],
        frameId: null,
        roundness: null,
        seed: makeSeed(),
        versionNonce: makeSeed(),
        updated: Date.now(),
        text,
        fontSize,
        fontFamily: 2, // Helvetica / clean sans in Excalidraw
        textAlign: 'left',
        verticalAlign: 'top',
        containerId: null,
        originalText: text,
        lineHeight,
        baseline: Math.ceil(fontSize * 0.9),
    };
};

/**
 * Computes a clean non-overlapping origin (x, y) below existing board elements.
 */
export const computeNextInsertOrigin = (
    existingElements: readonly Record<string, unknown>[]
): { x: number; y: number } => {
    const active = existingElements.filter((el) => el && el.isDeleted !== true);
    if (active.length === 0) {
        return { x: 80, y: 80 };
    }
    let minX = Number.POSITIVE_INFINITY;
    let maxY = Number.NEGATIVE_INFINITY;
    for (const el of active) {
        const x = typeof el.x === 'number' ? el.x : 0;
        const y = typeof el.y === 'number' ? el.y : 0;
        const h = typeof el.height === 'number' ? el.height : 0;
        if (x < minX) minX = x;
        if (y + h > maxY) maxY = y + h;
    }
    return {
        x: Number.isFinite(minX) ? minX : 80,
        y: Number.isFinite(maxY) ? maxY + 64 : 80,
    };
};

/**
 * Strips ephemeral Excalidraw UI state before persisting to PostgreSQL.
 */
export const serializeBoardScene = (
    elements: readonly Record<string, unknown>[],
    appState?: Record<string, unknown>,
    files?: Record<string, unknown>
): GroupBoardScene => {
    const activeElements = elements.filter((el) => el && el.isDeleted !== true);
    const persistedAppState: Record<string, unknown> = {};
    if (appState) {
        if (typeof appState.viewBackgroundColor === 'string') {
            persistedAppState.viewBackgroundColor = appState.viewBackgroundColor;
        }
        if (typeof appState.gridSize === 'number' || appState.gridSize === null) {
            persistedAppState.gridSize = appState.gridSize;
        }
    }
    return {
        elements: activeElements,
        appState: persistedAppState,
        files: files && typeof files === 'object' ? files : {},
    };
};

/**
 * Builds a single vocabulary card (grouped rectangle + title + translation/context).
 */
export const buildWordCardElements = (
    item: WordSetItem,
    originX: number,
    originY: number,
    cardWidth = 300
): { elements: BoardElementLike[]; height: number } => {
    const groupId = makeId('wcard');
    const padX = 16;
    const padY = 14;
    const innerWidth = cardWidth - padX * 2;

    const headerText = item.cefr ? `${item.text}  [${item.cefr}]` : item.text;
    const bodyLines: string[] = [];
    if (item.translation) {
        bodyLines.push(...wrapLines(item.translation, 34));
    } else if (item.definition) {
        bodyLines.push(...wrapLines(item.definition, 34));
    }
    if (item.context) {
        const snippet = wrapLines(`"${item.context}"`, 34).slice(0, 2);
        bodyLines.push(...snippet);
    }

    const titleEl = createTextElement(
        originX + padX,
        originY + padY,
        headerText,
        18,
        groupId,
        '#1f2937',
        innerWidth
    );

    const bodyText = bodyLines.join('\n');
    const bodyEl = bodyText
        ? createTextElement(
              originX + padX,
              originY + padY + titleEl.height + 8,
              bodyText,
              14,
              groupId,
              '#4b5563',
              innerWidth
          )
        : null;

    const totalHeight = Math.max(
        84,
        padY * 2 + titleEl.height + (bodyEl ? 8 + bodyEl.height : 0)
    );

    const rectEl = createRectangleElement(
        originX,
        originY,
        cardWidth,
        totalHeight,
        groupId,
        '#d4a373',
        '#fefae0'
    );

    const result: BoardElementLike[] = [rectEl, titleEl];
    if (bodyEl) result.push(bodyEl);
    return { elements: result, height: totalHeight };
};

/** Interface texts of a lesson card; English when the caller gives none. */
export interface LessonCardText {
    badge: string;
    untitled: string;
    due: (date: Date) => string;
    source: (source: string) => string;
}

const ENGLISH_LESSON_CARD: LessonCardText = {
    badge: 'LESSON',
    untitled: 'Untitled Lesson',
    due: (date) => `Due ${date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`,
    source: (source) => `Source: ${source}`,
};

/**
 * Builds a 2-column vocabulary board block for a group word set (up to 20 words).
 */
export const buildWordSetElements = (
    wordSet: WordSet,
    originX: number,
    originY: number,
    headerText = `Word Set: ${wordSet.title} (${wordSet.items.length} words)`,
    maxItems = 20
): BoardElementLike[] => {
    const headerGroupId = makeId('ws_hdr');
    const headerEl = createTextElement(
        originX,
        originY,
        headerText,
        22,
        headerGroupId,
        '#111827',
        620
    );

    const elements: BoardElementLike[] = [headerEl];
    const items = wordSet.items.slice(0, maxItems);
    const colWidth = 300;
    const colGap = 24;
    const rowGap = 20;
    const colY = [originY + headerEl.height + 16, originY + headerEl.height + 16];

    items.forEach((item, idx) => {
        const col = idx % 2;
        const x = originX + col * (colWidth + colGap);
        const y = colY[col];
        const card = buildWordCardElements(item, x, y, colWidth);
        elements.push(...card.elements);
        colY[col] += card.height + rowGap;
    });

    return elements;
};

/**
 * Builds a structured Lesson / Assignment card for the whiteboard.
 */
export const buildLessonCardElements = (
    assignment: AssignmentItem,
    originX: number,
    originY: number,
    text: LessonCardText = ENGLISH_LESSON_CARD
): BoardElementLike[] => {
    const groupId = makeId('lcard');
    const cardWidth = 420;
    const padX = 20;
    const padY = 18;
    const innerWidth = cardWidth - padX * 2;

    const metaParts: string[] = [text.badge];
    if (assignment.targetLevel) metaParts.push(assignment.targetLevel);
    if (assignment.dueAt) {
        const parsed = new Date(assignment.dueAt);
        if (!Number.isNaN(parsed.getTime())) {
            metaParts.push(text.due(parsed));
        }
    }

    const badgeEl = createTextElement(
        originX + padX,
        originY + padY,
        metaParts.join(' · '),
        12,
        groupId,
        '#6b7280',
        innerWidth
    );

    const titleLines = wrapLines(assignment.title, 34).join('\n');
    const titleEl = createTextElement(
        originX + padX,
        originY + padY + badgeEl.height + 6,
        titleLines || text.untitled,
        20,
        groupId,
        '#111827',
        innerWidth
    );

    const bodyLines: string[] = [];
    if (assignment.instructions) {
        bodyLines.push(...wrapLines(assignment.instructions, 46).slice(0, 4));
    }
    if (assignment.mediaSource) {
        bodyLines.push(text.source(assignment.mediaSource));
    }

    const bodyText = bodyLines.join('\n');
    const bodyEl = bodyText
        ? createTextElement(
              originX + padX,
              originY + padY + badgeEl.height + 6 + titleEl.height + 10,
              bodyText,
              14,
              groupId,
              '#374151',
              innerWidth
          )
        : null;

    const totalHeight = Math.max(
        116,
        padY * 2 + badgeEl.height + 6 + titleEl.height + (bodyEl ? 10 + bodyEl.height : 0)
    );

    const rectEl = createRectangleElement(
        originX,
        originY,
        cardWidth,
        totalHeight,
        groupId,
        '#2563eb',
        '#eff6ff'
    );

    const result: BoardElementLike[] = [rectEl, badgeEl, titleEl];
    if (bodyEl) result.push(bodyEl);
    return result;
};

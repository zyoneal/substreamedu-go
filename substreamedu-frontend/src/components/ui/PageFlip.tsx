/**
 * PageFlip — Physics-driven interactive page-turn book primitive.
 * Adapted from Kokonut UI (@dorianbaffier, MIT License) for SubStreamEdu's
 * Dual-Surface Design System (Pixzen Light Editorial & Warm Cinematic Espresso).
 * Preserves exact fold geometry, corner peek, spine constraint, and easing curves.
 */

import React, {
    type CSSProperties,
    type KeyboardEvent,
    type PointerEvent,
    type ReactNode,
    useCallback,
    useEffect,
    useImperativeHandle,
    useLayoutEffect,
    useRef,
    useState,
} from 'react';
import { animate, useReducedMotion } from 'framer-motion';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '../../lib/utils';
import styles from './PageFlip.module.css';

interface Pt {
    x: number;
    y: number;
}

/** A page being turned: which way, by which corner, and where that corner is. */
interface Turn {
    dir: 1 | -1;
    /** The corner's resting point, in book pixels. */
    corner: Pt;
    /** Where the corner is now. */
    at: Pt;
}

export interface PageFlipHandle {
    /** Flip forward (+1) or backward (-1) by one spread/page. */
    go: (dir: 1 | -1) => void;
    /** Jump (or flip if adjacent) to a 0-based page index. */
    goToPage: (pageIndex: number, options?: { animate?: boolean }) => void;
}

export interface PageFlipProps {
    /** Pages in reading order. The first is the cover, alone on the right. */
    pages: ReactNode[];
    /** Optional 0-based page index to display initially. Defaults to 0 (cover). */
    initialPage?: number;
    /** Called with the spread index after a page settles. */
    onSpreadChange?: (spread: number) => void;
    /** Called with 0-based [firstVisiblePage, lastVisiblePage] after a page settles. */
    onPageRangeChange?: (firstPageIndex: number, lastPageIndex: number) => void;
    /** Custom accessible label for the book container. */
    ariaLabel?: string;
    previousLabel?: string;
    nextLabel?: string;
    /** Text between the buttons, e.g. "2–3 of 10". */
    formatPosition?: (pages: string, total: number) => string;
    /** Hide built-in Previous / Next controls below the book. */
    hideNav?: boolean;
    /** What the book is made of: drawn under its pages and moves with them. */
    base?: (state: PageFlipState) => ReactNode;
    /** Stand at both ends of the controls below the book. */
    navStart?: ReactNode;
    navEnd?: ReactNode;
    className?: string;
}

export interface PageFlipState {
    /** Which halves are there: a closed book has only one. */
    left: boolean;
    right: boolean;
    /** The part of the book that has been turned over, 0 to 1. */
    turned: number;
    /** One page at a time. */
    single: boolean;
}

/** Below this frame width (px), the book shows one page at a time. */
const SINGLE_BELOW = 520;
/** Marks a layer that isn't drawn. */
const HIDDEN = Symbol('hidden');

interface Layers {
    left?: ReactNode;
    right?: ReactNode;
    /** The page being turned, on its own side. */
    turning?: ReactNode;
    /** What's printed on the back of the turning page. */
    back?: ReactNode | typeof HIDDEN;
}

/** Two pages open: the cover alone on the right, then pairs. */
function twoPages(pages: ReactNode[], spread: number, dir?: 1 | -1): Layers {
    const leftOf = (s: number) => (s > 0 ? pages[2 * s - 1] : undefined);
    const rightOf = (s: number) => pages[2 * s];
    if (!dir) {
        return { left: leftOf(spread), right: rightOf(spread) };
    }
    // While turning, what shows under the page is the next spread's.
    const target = spread + dir;
    return dir === 1
        ? {
              left: leftOf(spread),
              right: rightOf(target),
              turning: rightOf(spread),
              back: leftOf(target),
          }
        : {
              left: leftOf(target),
              right: rightOf(spread),
              turning: leftOf(spread),
              back: rightOf(target),
          };
}

/**
 * One page at a time: a page turns off to the left with blank paper on its
 * back, and turning back brings the previous page in over the current one.
 */
function onePage(pages: ReactNode[], page: number, dir?: 1 | -1): Layers {
    if (dir === 1) {
        return { right: pages[page + 1], turning: pages[page], back: null };
    }
    if (dir === -1) {
        return { right: pages[page], back: pages[page - 1] ?? HIDDEN };
    }
    return { right: pages[page] };
}

/** How far to slide a closed book so its one page sits in the middle. */
function centerShift({ left, right }: Layers): number {
    if (left === undefined) {
        return -0.25;
    }
    return right === undefined ? 0.25 : 0;
}

/** Convert a 0-based page index to its spread index for single or dual-page layout. */
export function pageIndexToSpread(pageIndex: number, pageCount: number, isSingle: boolean): number {
    if (pageCount <= 0) return 0;
    const clampedPage = Math.max(0, Math.min(pageCount - 1, pageIndex));
    if (isSingle) return clampedPage;
    if (clampedPage === 0) return 0;
    const maxSpread = Math.floor(pageCount / 2);
    return Math.min(maxSpread, Math.floor((clampedPage + 1) / 2));
}

/** Compute 0-based visible page range [first, last] for a spread index. */
function spreadToPageRange(
    spread: number,
    pageCount: number,
    isSingle: boolean
): [number, number] {
    if (pageCount <= 0) return [0, 0];
    if (isSingle) {
        const idx = Math.max(0, Math.min(pageCount - 1, spread));
        return [idx, idx];
    }
    const first = Math.max(0, Math.min(pageCount - 1, 2 * spread - 1));
    const last = Math.max(0, Math.min(pageCount - 1, 2 * spread));
    return [first, last];
}

/** Corner the pointer has to be within (px) for the page to lift on hover. */
const PEEK_ZONE = 64;
/** How far a hovered corner lifts toward the pointer, at most (px). */
const PEEK_MAX = 34;
/** Pointer travel that turns a press into a drag (px). */
const DRAG_SLOP = 4;
const TURN = { duration: 0.6, ease: [0.32, 0.72, 0, 1] as [number, number, number, number] };
const SETTLE = { duration: 0.32, ease: [0.23, 1, 0.32, 1] as [number, number, number, number] };

const sub = (a: Pt, b: Pt): Pt => ({ x: a.x - b.x, y: a.y - b.y });
const dot = (a: Pt, b: Pt): number => a.x * b.x + a.y * b.y;
const len = (a: Pt): number => Math.hypot(a.x, a.y);
const lerp = (a: Pt, b: Pt, t: number): Pt => ({
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
});

/** Keeps a point within `radius` of `center`. */
function within(p: Pt, center: Pt, radius: number): Pt {
    const d = sub(p, center);
    const l = len(d);
    if (l <= radius) {
        return p;
    }
    return { x: center.x + (d.x / l) * radius, y: center.y + (d.y / l) * radius };
}

/** The part of a polygon on one side of a line through `m` with normal `n`. */
function clipPolygon(poly: Pt[], m: Pt, n: Pt, keepNegative: boolean): Pt[] {
    const side = (p: Pt) => {
        const d = dot(sub(p, m), n);
        return keepNegative ? -d : d;
    };
    const out: Pt[] = [];
    for (let i = 0; i < poly.length; i++) {
        const a = poly[i];
        const b = poly[(i + 1) % poly.length];
        const da = side(a);
        const db = side(b);
        if (da >= 0) {
            out.push(a);
        }
        if ((da >= 0) !== (db >= 0)) {
            out.push(lerp(a, b, da / (da - db)));
        }
    }
    return out;
}

const polygon = (points: Pt[], dx: number): string =>
    points.length
        ? `polygon(${points.map((p) => `${(p.x - dx).toFixed(2)}px ${p.y.toFixed(2)}px`).join(', ')})`
        : 'polygon(0 0)';

interface FoldResult {
    front: CSSProperties;
    flap: CSSProperties;
    progress: number;
}

/**
 * Where everything goes for a corner at `at`: the fold is the line halfway
 * between the corner's rest and where it is now. The page keeps the spine
 * side, and the flap (its back) is mirrored across the fold.
 */
function foldStyles(turn: Turn, w: number, h: number): FoldResult | null {
    const x0 = turn.dir === 1 ? w : 0;
    const page: Pt[] = [
        { x: x0, y: 0 },
        { x: x0 + w, y: 0 },
        { x: x0 + w, y: h },
        { x: x0, y: h },
    ];
    const d = sub(turn.at, turn.corner);
    const l = len(d);
    if (l < 0.5) {
        return null;
    }
    const n = { x: d.x / l, y: d.y / l };
    const m = lerp(turn.corner, turn.at, 0.5);
    const front = clipPolygon(page, m, n, false);
    const flap = clipPolygon(page, m, n, true);
    // Reflection across the fold: X -> A X + b.
    const a = 1 - 2 * n.x * n.x;
    const bc = -2 * n.x * n.y;
    const dd = 1 - 2 * n.y * n.y;
    const k = 2 * dot(m, n);
    const bx = k * n.x;
    const by = k * n.y;
    // The flap element sits at the page's spot; CSS moves it from there.
    const e = a * x0 + bx - x0;
    const f = bc * x0 + by;
    return {
        front: { clipPath: polygon(front, x0) },
        flap: {
            clipPath: polygon(flap, x0),
            transform: `matrix(${a}, ${bc}, ${bc}, ${dd}, ${e}, ${f})`,
        },
        /** How far through the turn, for the shadow. */
        progress: Math.min(1, l / (2 * w)),
    };
}

function isInteractiveTarget(target: EventTarget | null): boolean {
    if (!(target instanceof Element)) return false;
    return Boolean(target.closest('button, a, input, textarea, select, [data-no-flip="true"]'));
}

export const PageFlip = React.forwardRef<PageFlipHandle, PageFlipProps>(
    (
        {
            pages,
            initialPage = 0,
            onSpreadChange,
            onPageRangeChange,
            ariaLabel = 'Interactive book',
            previousLabel = 'Previous page',
            nextLabel = 'Next page',
            formatPosition = (visible, total) => `${visible} of ${total}`,
            hideNav = false,
            base,
            navStart,
            navEnd,
            className,
        },
        ref
    ) => {
        const reduceMotion = useReducedMotion();
        const bookRef = useRef<HTMLDivElement>(null);
        const frameRef = useRef<HTMLDivElement>(null);
        const [size, setSize] = useState({ w: 0, h: 0 });
        /** Narrow frames show one page at a time; the spine sits off to the left. */
        const [single, setSingle] = useState(false);
        const singleRef = useRef(false);
        const openingPage = useRef(initialPage);
        // The spread on two pages, or the page on one.
        const [spread, setSpread] = useState(() =>
            pageIndexToSpread(initialPage, pages.length, false)
        );
        const spreadRef = useRef(spread);
        spreadRef.current = spread;

        const [turn, setTurn] = useState<Turn | null>(null);
        const [isDragging, setIsDragging] = useState(false);
        /** The spread a committed turn is heading for, so the book recenters with it. */
        const [heading, setHeading] = useState<number | null>(null);
        const turnRef = useRef<Turn | null>(null);
        const pressRef = useRef<{
            start: Pt;
            dragging: boolean;
            back?: boolean;
        } | null>(null);
        const animRef = useRef<ReturnType<typeof animate> | null>(null);
        const playingRef = useRef(false);
        /** A turn that will finish on its own: presses wait for it. */
        const committingRef = useRef(false);
        const onSpreadChangeRef = useRef(onSpreadChange);
        onSpreadChangeRef.current = onSpreadChange;
        const onPageRangeChangeRef = useRef(onPageRangeChange);
        onPageRangeChangeRef.current = onPageRangeChange;
        const pagesLenRef = useRef(pages.length);
        pagesLenRef.current = pages.length;

        const spreads = single ? Math.max(1, pages.length) : Math.floor(pages.length / 2) + 1;

        const notifySpreadChange = useCallback((nextSpread: number, isSingleLayout: boolean) => {
            onSpreadChangeRef.current?.(nextSpread);
            const [firstIdx, lastIdx] = spreadToPageRange(
                nextSpread,
                pagesLenRef.current,
                isSingleLayout
            );
            onPageRangeChangeRef.current?.(firstIdx, lastIdx);
        }, []);

        // Clamp spread if pages.length shrinks (e.g., font size reduced -> fewer pages)
        useEffect(() => {
            const maxSpread = Math.max(0, spreads - 1);
            if (spreadRef.current > maxSpread) {
                spreadRef.current = maxSpread;
                setSpread(maxSpread);
            }
        }, [spreads]);

        useLayoutEffect(() => {
            const book = bookRef.current;
            const frame = frameRef.current;
            if (!(book && frame)) {
                return undefined;
            }
            let firstMeasurement = true;
            const measure = () => {
                const frameWidth = frame.clientWidth;
                // Ignore 0-width measurement (e.g., detached/jsdom) for narrow switching
                // so desktop spread semantics remain stable unless genuinely narrow (<520px).
                const narrow = frameWidth > 0 && frameWidth < SINGLE_BELOW;
                if (narrow !== singleRef.current) {
                    singleRef.current = narrow;
                    setSingle(narrow);
                    // Keep the same page in view when the layout changes.
                    if (firstMeasurement && narrow) {
                        setSpread(pageIndexToSpread(openingPage.current, pagesLenRef.current, true));
                    } else {
                        setSpread(s => narrow ? Math.max(0, 2 * s - 1) : Math.ceil(s / 2));
                    }
                }
                if (frameWidth > 0) firstMeasurement = false;
                setSize({ w: book.clientWidth / 2, h: book.clientHeight });
            };
            measure();
            if (typeof ResizeObserver === 'undefined') {
                return undefined;
            }
            const observer = new ResizeObserver(measure);
            observer.observe(frame);
            observer.observe(book);
            return () => observer.disconnect();
        }, []);

        useEffect(() => () => animRef.current?.stop(), []);

        const stop = useCallback(() => {
            animRef.current?.stop();
            playingRef.current = false;
        }, []);

        const setAt = useCallback((next: Turn | null) => {
            turnRef.current = next;
            setTurn(next);
        }, []);

        /** Keeps the corner where paper can reach: the page stays on its spine. */
        const reach = useCallback(
            (p: Pt, corner: Pt) => {
                const { w, h } = size;
                const spineSame = { x: w, y: corner.y };
                const spineOther = { x: w, y: corner.y === 0 ? h : 0 };
                return within(within(p, spineSame, w), spineOther, Math.hypot(w, h));
            },
            [size]
        );

        const cornerFor = useCallback(
            (dir: 1 | -1, y: number): Pt => ({
                x: dir === 1 ? 2 * size.w : 0,
                y: y < size.h / 2 ? 0 : size.h,
            }),
            [size]
        );

        /** Runs the corner from where it is to `to`, lifting it on the way over. */
        const run = useCallback(
            (from: Turn, to: Pt, complete: boolean) => {
                stop();
                const start = from.at;
                const lift = complete
                    ? size.h * 0.14 * (from.corner.y === 0 ? 1 : -1)
                    : 0;
                committingRef.current = complete;
                const next = spreadRef.current + from.dir;
                if (complete) {
                    setHeading(next);
                }
                playingRef.current = true;
                animRef.current = animate(0, 1, {
                    ...(complete ? TURN : SETTLE),
                    onUpdate: (t) => {
                        const p = lerp(start, to, t);
                        setAt({
                            ...from,
                            at: { x: p.x, y: p.y + Math.sin(Math.PI * t) * lift },
                        });
                    },
                    onComplete: () => {
                        playingRef.current = false;
                        committingRef.current = false;
                        setAt(null);
                        setHeading(null);
                        if (complete) {
                            spreadRef.current = next;
                            setSpread(next);
                            notifySpreadChange(next, singleRef.current);
                        }
                    },
                });
            },
            [notifySpreadChange, setAt, size.h, stop]
        );

        const canTurn = useCallback(
            (dir: 1 | -1) =>
                dir === 1 ? spreadRef.current < spreads - 1 : spreadRef.current > 0,
            [spreads]
        );

        const go = useCallback(
            (dir: 1 | -1) => {
                if (!canTurn(dir) || committingRef.current) {
                    return;
                }
                if (reduceMotion || !size.w) {
                    const next = spreadRef.current + dir;
                    spreadRef.current = next;
                    setSpread(next);
                    notifySpreadChange(next, singleRef.current);
                    return;
                }
                const corner = cornerFor(dir, size.h);
                run(
                    { dir, corner, at: { x: corner.x - dir * 1, y: corner.y - 1 } },
                    { x: corner.x - dir * 2 * size.w, y: corner.y },
                    true
                );
            },
            [canTurn, cornerFor, notifySpreadChange, reduceMotion, run, size.h, size.w]
        );

        const goToPage = useCallback(
            (pageIndex: number, options?: { animate?: boolean }) => {
                const targetSpread = pageIndexToSpread(
                    pageIndex,
                    pagesLenRef.current,
                    singleRef.current
                );
                const diff = targetSpread - spreadRef.current;
                if (diff === 0) return;

                if (
                    options?.animate &&
                    Math.abs(diff) === 1 &&
                    !reduceMotion &&
                    size.w > 0 &&
                    !committingRef.current
                ) {
                    go(diff > 0 ? 1 : -1);
                    return;
                }

                stop();
                committingRef.current = false;
                setAt(null);
                setHeading(null);
                spreadRef.current = targetSpread;
                setSpread(targetSpread);
                notifySpreadChange(targetSpread, singleRef.current);
            },
            [go, notifySpreadChange, reduceMotion, setAt, size.w, stop]
        );

        useImperativeHandle(
            ref,
            () => ({
                go,
                goToPage,
            }),
            [go, goToPage]
        );

        const local = (event: PointerEvent): Pt => {
            const rect = bookRef.current?.getBoundingClientRect();
            return rect
                ? { x: event.clientX - rect.left, y: event.clientY - rect.top }
                : { x: 0, y: 0 };
        };

        const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
            if (event.button !== 0 || !size.w || committingRef.current) {
                return;
            }
            const p = local(event);
            // On one page, its left edge goes back and the rest turns forward.
            const backZone = single && p.x < size.w * 1.3;
            const dir: 1 | -1 = p.x >= size.w && !backZone ? 1 : -1;
            if (!canTurn(dir)) {
                return;
            }

            const current = turnRef.current;
            const corner = current?.dir === dir ? current.corner : cornerFor(dir, p.y);
            const inCornerZone = len(sub(p, corner)) < PEEK_ZONE;

            // Allow clicking words, selecting text, and clicking links/buttons away from corners.
            if (!inCornerZone && isInteractiveTarget(event.target)) {
                return;
            }

            if (reduceMotion) {
                // No corner to drag: a press turns the page in place.
                go(dir);
                return;
            }
            stop();
            try {
                event.currentTarget.setPointerCapture(event.pointerId);
            } catch {
                // Pointer capture unavailable in some environments
            }
            pressRef.current = { start: p, dragging: false };
            if (single && dir === -1) {
                pressRef.current = { start: p, dragging: false, back: true };
                return;
            }
            setAt({ dir, corner, at: current?.dir === dir ? current.at : corner });
        };

        /** A corner near the pointer lifts a little, inviting the turn. */
        const peek = (p: Pt) => {
            const dir: 1 | -1 = p.x >= size.w ? 1 : -1;
            const corner = cornerFor(dir, p.y);
            const near = canTurn(dir) && len(sub(p, corner)) < PEEK_ZONE;
            const current = turnRef.current;
            if (!near) {
                if (current) {
                    run(current, current.corner, false);
                }
                return;
            }
            stop();
            const toward = sub(p, corner);
            const l = Math.max(1, len(toward));
            const lift = Math.min(PEEK_MAX, l * 0.6 + 14);
            setAt({
                dir,
                corner,
                at: reach(
                    {
                        x: corner.x + (toward.x / l) * lift,
                        y: corner.y + (toward.y / l) * lift,
                    },
                    corner
                ),
            });
        };

        const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
            const p = local(event);
            const press = pressRef.current;
            const current = turnRef.current;
            if (press?.back) {
                press.dragging = press.dragging || len(sub(p, press.start)) >= DRAG_SLOP;
                return;
            }
            if (press && current) {
                if (!press.dragging && len(sub(p, press.start)) < DRAG_SLOP) {
                    return;
                }
                if (!press.dragging) {
                    press.dragging = true;
                    setIsDragging(true);
                }
                setAt({ ...current, at: reach(p, current.corner) });
                return;
            }
            if (event.pointerType === 'mouse' && !playingRef.current && !reduceMotion && size.w) {
                peek(p);
            }
        };

        const onPointerUp = () => {
            const press = pressRef.current;
            const current = turnRef.current;
            pressRef.current = null;
            setIsDragging(false);
            if (press?.back) {
                if (!press.dragging) {
                    go(-1);
                }
                return;
            }
            // Only a press that started on the page turns it: a release after a
            // right click, or a press that began outside, leaves a peek to settle.
            if (!(press && current)) {
                return;
            }
            // A tap turns the page; a drag turns it once the corner crosses the spine.
            const crossed =
                current.dir === 1 ? current.at.x < size.w : current.at.x > size.w;
            const complete = press.dragging ? crossed : true;
            run(
                current,
                complete
                    ? {
                          x: current.corner.x - current.dir * 2 * size.w,
                          y: current.corner.y,
                      }
                    : current.corner,
                complete
            );
        };

        const onPointerLeave = () => {
            const current = turnRef.current;
            if (!pressRef.current && current && !playingRef.current) {
                run(current, current.corner, false);
            }
        };

        const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
            if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
                event.preventDefault();
                go(event.key === 'ArrowRight' ? 1 : -1);
            }
        };

        const fold = turn && size.w ? foldStyles(turn, size.w, size.h) : null;
        const { left, right, turning, back } = single
            ? onePage(pages, spread, turn?.dir)
            : twoPages(pages, spread, turn?.dir);
        // A closed book sits centered: the cover alone, or the back alone.
        const shift = single ? 0 : centerShift(twoPages(pages, heading ?? spread));
        const first = single ? spread + 1 : Math.max(1, 2 * spread);
        const closing = heading ?? spread;
        const halves = twoPages(pages, closing);
        const last = single ? spread + 1 : Math.min(pages.length, 2 * spread + 1);

        return (
            <div
                className={cn(styles.frame, className)}
                data-solid={base ? true : undefined}
                ref={frameRef}
                role="region"
                aria-label={ariaLabel}
                data-testid="page-flip-book"
            >
                <div
                    className={cn(
                        styles.stage,
                        single ? styles.stageSingle : styles.stageSpread
                    )}
                    style={{ transform: `translateX(${single ? -50 : shift * 100}%)` }}
                >
                    <div
                        className={cn(styles.book, isDragging && styles.bookDragging)}
                        onPointerCancel={onPointerUp}
                        onPointerDown={onPointerDown}
                        onPointerLeave={onPointerLeave}
                        onPointerMove={onPointerMove}
                        onPointerUp={onPointerUp}
                        ref={bookRef}
                    >
                        {base?.({
                            left: !single && halves.left !== undefined,
                            right: single || halves.right !== undefined,
                            turned: spreads > 1 ? closing / (spreads - 1) : 0,
                            single,
                        })}
                        {left !== undefined && <Paper side="left">{left}</Paper>}
                        {right !== undefined && <Paper side="right">{right}</Paper>}
                        {turn && fold && turning !== undefined && (
                            <Paper side={turn.dir === 1 ? 'right' : 'left'} style={fold.front}>
                                {turning}
                            </Paper>
                        )}
                        {turn && !fold && turning !== undefined && (
                            <Paper side={turn.dir === 1 ? 'right' : 'left'}>{turning}</Paper>
                        )}
                        {turn && fold && back !== undefined && back !== HIDDEN && (
                            // The shadow sits on a wrapper: a clip on the same element would cut it off.
                            <div
                                className={styles.flapShadowWrapper}
                                style={{
                                    filter: `drop-shadow(0 ${(2 + fold.progress * 6).toFixed(2)}px ${(6 + fold.progress * 10).toFixed(2)}px rgb(0 0 0 / ${(0.12 + (1 - fold.progress) * 0.1).toFixed(3)}))`,
                                }}
                            >
                                <Paper
                                    back
                                    side={turn.dir === 1 ? 'right' : 'left'}
                                    style={fold.flap}
                                >
                                    {back}
                                </Paper>
                            </div>
                        )}
                    </div>
                </div>

                {!hideNav && (
                    <div className={styles.navBar} data-ends={Boolean(navStart || navEnd)}>
                        {navStart}
                        <span className={styles.navSteps}>
                        <NavButton
                            disabled={spread === 0}
                            label={previousLabel}
                            onClick={() => go(-1)}
                            onKeyDown={onKeyDown}
                        >
                            <ChevronLeft size={16} strokeWidth={1.75} aria-hidden="true" />
                        </NavButton>
                        <span aria-live="polite" className={styles.navCounter}>
                            {formatPosition(first === last ? `${first}` : `${first}–${last}`, pages.length)}
                        </span>
                        <NavButton
                            disabled={spread >= spreads - 1}
                            label={nextLabel}
                            onClick={() => go(1)}
                            onKeyDown={onKeyDown}
                        >
                            <ChevronRight size={16} strokeWidth={1.75} aria-hidden="true" />
                        </NavButton>
                        </span>
                        {navEnd}
                    </div>
                )}
            </div>
        );
    }
);

PageFlip.displayName = 'PageFlip';

function Paper({
    side,
    back = false,
    style,
    children,
}: {
    side: 'left' | 'right';
    back?: boolean;
    style?: CSSProperties;
    children: ReactNode;
}) {
    return (
        <div
            className={cn(
                styles.paper,
                back ? styles.paperBack : styles.paperFront,
                side === 'left' ? styles.paperLeft : styles.paperRight
            )}
            style={style}
        >
            {/* The gutter: paper curving into the spine, underneath the text. */}
            <span
                aria-hidden="true"
                className={cn(
                    styles.gutter,
                    side === 'left' ? styles.gutterLeft : styles.gutterRight
                )}
            />
            {/* The back of a page reads the right way round once it's folded over. */}
            <div className={cn(styles.paperInner, back && styles.paperInnerFlipped)}>
                <div className={styles.paperContent}>{children}</div>
            </div>
        </div>
    );
}

function NavButton({
    children,
    label,
    disabled,
    onClick,
    onKeyDown,
}: {
    children: ReactNode;
    label: string;
    disabled: boolean;
    onClick: () => void;
    onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => void;
}) {
    return (
        <button
            // aria-disabled, not disabled: the last press keeps focus on the button,
            // so the arrow keys keep working.
            aria-disabled={disabled || undefined}
            aria-label={label}
            className={styles.navButton}
            onClick={() => {
                if (!disabled) onClick();
            }}
            onKeyDown={onKeyDown}
            type="button"
        >
            {children}
        </button>
    );
}

export default PageFlip;

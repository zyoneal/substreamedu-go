import React, { useCallback, useEffect, useRef } from 'react';
import { cn } from '../../lib/utils';
import styles from './StepProgress.module.css';

export interface StepProgressItem {
  id: string;
  label: string;
}

export interface StepProgressProps {
  steps: readonly StepProgressItem[];
  /** Zero-based index of the current step. Reaching the final index marks all steps done. */
  currentStep: number;
  /** Optional handler invoked when a user clicks a completed step (index < currentStep). */
  onStepClick?: (index: number) => void;
  ariaLabel?: string;
  className?: string;
}

interface SpringState {
  x: number;
  v: number;
  t: number;
  k: number;
  c: number;
}

interface StepSpringGroup {
  fill: SpringState;
  check: SpringState;
  pop: SpringState;
  active: SpringState;
  checkDelay: number;
}

/** Exact spring stiffness & damping parameters from DesignBookmark Step Progress. */
export const STEP_LINE_SPRING = { k: 160, c: 22 } as const;
export const STEP_FILL_SPRING = { k: 260, c: 24 } as const;
export const STEP_CHECK_SPRING = { k: 140, c: 20 } as const;
export const STEP_POP_SPRING = { k: 500, c: 14 } as const;
export const STEP_ACTIVE_SPRING = { k: 300, c: 26 } as const;
export const CHECK_DRAW_DELAY_SEC = 0.12;
export const CHECK_PATH_LENGTH = 22;

const SUBSTEPS = 4;
const SETTLE_EPS = 0.001;

const clamp = (v: number, min: number, max: number): number => Math.max(min, Math.min(max, v));

const createSpring = (x: number, k: number, c: number, reduced: boolean): SpringState => ({
  x,
  v: 0,
  t: x,
  k,
  c: reduced ? 2 * Math.sqrt(k) : c,
});

const tuneSpring = (s: SpringState, k: number, c: number, reduced: boolean): void => {
  s.k = k;
  s.c = reduced ? 2 * Math.sqrt(k) : c;
};

const stepSpring = (s: SpringState, dt: number): void => {
  const a = -s.k * (s.x - s.t) - s.c * s.v;
  s.v += a * dt;
  s.x += s.v * dt;
};

const isSettled = (s: SpringState): boolean =>
  Math.abs(s.x - s.t) < SETTLE_EPS && Math.abs(s.v) < SETTLE_EPS;

const snapIfSettled = (s: SpringState): void => {
  if (isSettled(s)) {
    s.x = s.t;
    s.v = 0;
  }
};

export const StepProgress: React.FC<StepProgressProps> = ({
  steps,
  currentStep,
  onStepClick,
  ariaLabel = 'Progress',
  className,
}) => {
  const count = steps.length;
  const clampedStep = count > 0 ? clamp(currentStep, 0, count - 1) : 0;

  const barRef = useRef<HTMLSpanElement>(null);
  const dotRefs = useRef<(HTMLElement | null)[]>([]);
  const numRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const pathRefs = useRef<(SVGPathElement | null)[]>([]);

  const reducedRef = useRef(false);
  const rafRef = useRef(0);
  const lastTimeRef = useRef(0);
  const prevStepRef = useRef(-1);

  const lineSpringRef = useRef<SpringState>(
    createSpring(0, STEP_LINE_SPRING.k, STEP_LINE_SPRING.c, false)
  );
  const stepSpringsRef = useRef<StepSpringGroup[]>([]);

  const ensureSprings = useCallback((len: number, reduced: boolean) => {
    const existing = stepSpringsRef.current;
    if (existing.length === len) {
      return existing;
    }
    const next: StepSpringGroup[] = Array.from({ length: len }, (_, idx) => {
      if (idx < existing.length) {
        return existing[idx];
      }
      return {
        fill: createSpring(0, STEP_FILL_SPRING.k, STEP_FILL_SPRING.c, reduced),
        check: createSpring(0, STEP_CHECK_SPRING.k, STEP_CHECK_SPRING.c, reduced),
        pop: createSpring(1, STEP_POP_SPRING.k, STEP_POP_SPRING.c, reduced),
        active: createSpring(0, STEP_ACTIVE_SPRING.k, STEP_ACTIVE_SPRING.c, reduced),
        checkDelay: 0,
      };
    });
    stepSpringsRef.current = next;
    return next;
  }, []);

  const paint = useCallback(() => {
    const bar = barRef.current;
    const line = lineSpringRef.current;
    if (bar) {
      bar.style.width = `${(clamp(line.x, 0, 1) * 100).toFixed(3)}%`;
    }

    const groups = stepSpringsRef.current;
    for (let k = 0; k < groups.length; k++) {
      const s = groups[k];
      const dot = dotRefs.current[k];
      const num = numRefs.current[k];
      const path = pathRefs.current[k];

      const f = clamp(s.fill.x, 0, 1);
      const o = clamp(s.active.x, 0, 1);
      const c = clamp(s.check.x, 0, 1);

      if (dot) {
        dot.style.background =
          f > 0.01
            ? `color-mix(in srgb, var(--color-success) ${(f * 100).toFixed(1)}%, var(--color-surface-elevated))`
            : o > 0.01
              ? `color-mix(in srgb, var(--color-primary) ${(o * 100).toFixed(1)}%, var(--color-surface-elevated))`
              : '';
        dot.style.color = o > 0.5 ? 'var(--color-on-primary)' : '';
        dot.style.transform = `scale(${s.pop.x.toFixed(4)})`;
      }
      if (num) {
        num.style.opacity = (1 - f).toFixed(3);
      }
      if (path) {
        path.style.strokeDashoffset = (CHECK_PATH_LENGTH * (1 - c)).toFixed(2);
      }
    }
  }, []);

  const startLoop = useCallback(() => {
    if (rafRef.current) {
      return;
    }
    lastTimeRef.current = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(Math.max((now - lastTimeRef.current) / 1000, 0), 1 / 30);
      lastTimeRef.current = now;
      const subDt = dt / SUBSTEPS;

      const line = lineSpringRef.current;
      const groups = stepSpringsRef.current;

      for (let stepIdx = 0; stepIdx < SUBSTEPS; stepIdx++) {
        stepSpring(line, subDt);
        for (let k = 0; k < groups.length; k++) {
          const s = groups[k];
          if (s.checkDelay > 0) {
            s.checkDelay = Math.max(0, s.checkDelay - subDt);
            if (s.checkDelay === 0) {
              s.check.t = 1;
            }
          }
          stepSpring(s.fill, subDt);
          stepSpring(s.check, subDt);
          stepSpring(s.pop, subDt);
          stepSpring(s.active, subDt);
        }
      }

      let allSettled = isSettled(line);
      for (let k = 0; k < groups.length; k++) {
        const s = groups[k];
        if (
          s.checkDelay > 0 ||
          !isSettled(s.fill) ||
          !isSettled(s.check) ||
          !isSettled(s.pop) ||
          !isSettled(s.active)
        ) {
          allSettled = false;
          break;
        }
      }

      if (allSettled) {
        snapIfSettled(line);
        for (let k = 0; k < groups.length; k++) {
          const s = groups[k];
          snapIfSettled(s.fill);
          snapIfSettled(s.check);
          snapIfSettled(s.pop);
          snapIfSettled(s.active);
        }
        paint();
        rafRef.current = 0;
        return;
      }

      paint();
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
  }, [paint]);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return undefined;
    }
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => {
      const reduced = query.matches;
      reducedRef.current = reduced;
      tuneSpring(lineSpringRef.current, STEP_LINE_SPRING.k, STEP_LINE_SPRING.c, reduced);
      stepSpringsRef.current.forEach((s) => {
        tuneSpring(s.fill, STEP_FILL_SPRING.k, STEP_FILL_SPRING.c, reduced);
        tuneSpring(s.check, STEP_CHECK_SPRING.k, STEP_CHECK_SPRING.c, reduced);
        tuneSpring(s.pop, STEP_POP_SPRING.k, STEP_POP_SPRING.c, reduced);
        tuneSpring(s.active, STEP_ACTIVE_SPRING.k, STEP_ACTIVE_SPRING.c, reduced);
      });
    };
    sync();
    if (typeof query.addEventListener === 'function') {
      query.addEventListener('change', sync);
      return () => query.removeEventListener('change', sync);
    }
    return undefined;
  }, []);

  useEffect(() => {
    if (count === 0) {
      return;
    }
    const reduced = reducedRef.current;
    const groups = ensureSprings(count, reduced);
    const line = lineSpringRef.current;
    const targetProgress = count > 1 ? clampedStep / (count - 1) : 1;
    line.t = targetProgress;

    const changed = prevStepRef.current !== clampedStep;
    prevStepRef.current = clampedStep;

    for (let k = 0; k < count; k++) {
      const s = groups[k];
      const done = k < clampedStep || (clampedStep === count - 1 && k === count - 1);
      const isCurrent = k === clampedStep && !done;

      s.fill.t = done ? 1 : 0;
      s.active.t = isCurrent ? 1 : 0;

      if (done) {
        if (s.check.t !== 1 && s.checkDelay === 0) {
          if (reduced) {
            s.check.t = 1;
          } else {
            s.checkDelay = CHECK_DRAW_DELAY_SEC;
          }
        }
      } else {
        s.checkDelay = 0;
        s.check.t = 0;
      }
    }

    if (changed && !reduced && groups[clampedStep]) {
      groups[clampedStep].pop.x = 0.7;
      groups[clampedStep].pop.v = 6;
    }

    paint();
    startLoop();
  }, [count, clampedStep, ensureSprings, paint, startLoop]);

  useEffect(() => {
    return () => {
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = 0;
      }
    };
  }, []);

  if (count === 0) {
    return null;
  }

  return (
    <div className={cn(styles.root, className)} role="group" aria-label={ariaLabel}>
      <div className={styles.track}>
        <span ref={barRef} className={styles.bar} aria-hidden="true" />
        <ol className={styles.dots}>
          {steps.map((stepItem, index) => {
            const leftPct = count > 1 ? `${(index / (count - 1)) * 100}%` : '50%';
            const isDone =
              index < clampedStep || (clampedStep === count - 1 && index === count - 1);
            const isCurrent = index === clampedStep;
            const canClick = Boolean(onStepClick && index < clampedStep && clampedStep < count - 1);

            const content = (
              <>
                <span
                  ref={(el) => {
                    numRefs.current[index] = el;
                  }}
                  className={styles.dotNumber}
                  aria-hidden="true"
                >
                  {index + 1}
                </span>
                <svg className={styles.dotCheck} viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    ref={(el) => {
                      pathRefs.current[index] = el;
                    }}
                    d="M5 12.5l4.5 4.5L19 7.5"
                    strokeDasharray={CHECK_PATH_LENGTH}
                    strokeDashoffset={CHECK_PATH_LENGTH}
                  />
                </svg>
              </>
            );

            return (
              <li
                key={stepItem.id}
                className={styles.dotItem}
                style={{ left: leftPct }}
                aria-current={isCurrent ? 'step' : undefined}
                data-step-state={isDone ? 'done' : isCurrent ? 'current' : 'upcoming'}
              >
                {canClick ? (
                  <button
                    ref={(el) => {
                      dotRefs.current[index] = el;
                    }}
                    type="button"
                    className={cn(styles.dot, styles.dotInteractive)}
                    onClick={() => onStepClick?.(index)}
                    aria-label={stepItem.label}
                  >
                    {content}
                  </button>
                ) : (
                  <span
                    ref={(el) => {
                      dotRefs.current[index] = el;
                    }}
                    className={styles.dot}
                    aria-label={stepItem.label}
                  >
                    {content}
                  </span>
                )}
              </li>
            );
          })}
        </ol>
      </div>

      <div className={styles.names} aria-hidden="true">
        {steps.map((stepItem, index) => {
          const leftPct = count > 1 ? `${(index / (count - 1)) * 100}%` : '50%';
          return (
            <span
              key={stepItem.id}
              className={cn(styles.name, index <= clampedStep && styles.nameActive)}
              style={{ left: leftPct }}
            >
              {stepItem.label}
            </span>
          );
        })}
      </div>
    </div>
  );
};

export default StepProgress;

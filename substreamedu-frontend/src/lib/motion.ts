/**
 * Canonical Framer Motion presets ("Quiet Instrument" — DESIGN.md §7).
 * - Critically damped default (`bounce: 0`), <= 250ms ceiling for UI chrome.
 * - `springFlick` reserved strictly for momentum/gesture-driven interactions (e.g. SwipeDeck).
 * - Zero infinite decorative animations.
 */

export const EASE_OUT = [0.23, 1, 0.32, 1] as const;
export const EASE_IN = [0.4, 0, 1, 1] as const;

/** Critically damped spring for layout, segmented thumb, sheets, and panels. */
export const spring = {
  type: 'spring' as const,
  bounce: 0,
  duration: 0.25,
};

/** Slight momentum overshoot, only when preceded by a user flick/drag release. */
export const springFlick = {
  type: 'spring' as const,
  bounce: 0.15,
  duration: 0.3,
};

/** Fast state/opacity transition (150ms). */
export const fadeTransition = {
  duration: 0.15,
  ease: EASE_OUT,
};

/** Overlay / popover / modal enter transition (200ms). */
export const overlayTransition = {
  duration: 0.2,
  ease: EASE_OUT,
};

/** Exit transition (150ms, ~0.75x enter). */
export const exitTransition = {
  duration: 0.15,
  ease: EASE_IN,
};

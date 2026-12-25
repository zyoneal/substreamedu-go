import React, { useEffect, useRef } from 'react';
import { prefersReducedMotion } from '../../PhraseStage/usePhraseStage';
import styles from './VideoHall.module.css';

export interface FlightPlan {
  readonly rect: Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>;
  /** The picture already shown on the screen, if there is one. */
  readonly picture?: string;
  /** Opens the video. */
  readonly open: () => void;
}

const FLY_MS = 520;
const FADE_MS = 360;

export function planFlight(screen: HTMLElement, open: () => void): FlightPlan {
  const picture = screen.querySelector<HTMLImageElement>('img[data-ready]')?.currentSrc;
  return { rect: screen.getBoundingClientRect(), picture, open };
}

/** The visitor flies into the chosen screen; the player opens behind it and the screen fades away. */
export function Flight({ plan, onEnd }: { plan: FlightPlan; onEnd: () => void }) {
  const sheet = useRef<HTMLDivElement>(null);
  const end = useRef(onEnd);
  end.current = onEnd;

  useEffect(() => {
    const element = sheet.current;
    const { rect, open } = plan;
    if (!element?.animate || prefersReducedMotion()) {
      open();
      end.current();
      return undefined;
    }
    const x = rect.left + rect.width / 2 - window.innerWidth / 2;
    const y = rect.top + rect.height / 2 - window.innerHeight / 2;
    element.animate([
      { transform: `translate(${x}px, ${y}px) scale(${rect.width / window.innerWidth}, ${rect.height / window.innerHeight})` },
      { transform: 'none' },
    ], { duration: FLY_MS, easing: 'cubic-bezier(0.6, 0, 0.2, 1)', fill: 'both' });
    // Timers and not animation events: the video has to open in a hidden tab too.
    let fading = 0;
    const flying = window.setTimeout(() => {
      open();
      element.animate([{ opacity: 1 }, { opacity: 0 }], { duration: FADE_MS, easing: 'ease-in', fill: 'both' });
      fading = window.setTimeout(() => end.current(), FADE_MS);
    }, FLY_MS);
    return () => { window.clearTimeout(flying); window.clearTimeout(fading); };
  }, [plan]);

  return (
    <div ref={sheet} className={styles.flight} aria-hidden="true">
      {plan.picture && <img src={plan.picture} alt="" />}
    </div>
  );
}

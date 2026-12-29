import React from 'react';
import { ArrowLeft, ArrowRight, Rotate3D } from 'lucide-react';
import styles from './Room.module.css';

interface Props {
  answered: boolean;
  pending?: boolean;
  onReveal: () => void;
  onRate: (direction: -1 | 1) => void;
  reveal: string;
  forgot: string;
  remember: string;
}

/** Two doors at the bottom of the room. A dragged phrase lights up the door it is heading for. */
export function AnswerBar({ answered, pending = false, onReveal, onRate, reveal, forgot, remember }: Props) {
  if (!answered) {
    return (
      <div className={styles.bar} key="reveal">
        <button type="button" className={styles.strong} onClick={onReveal} aria-keyshortcuts="Space Enter">
          <Rotate3D size={24} aria-hidden="true" /><span>{reveal}</span><kbd aria-hidden="true">Space</kbd>
        </button>
      </div>
    );
  }
  return (
    <div className={styles.bar} key="rate" aria-busy={pending}>
      <button type="button" className={styles.forgot} disabled={pending} onClick={() => onRate(-1)} aria-keyshortcuts="1">
        <ArrowLeft size={24} aria-hidden="true" /><span>{forgot}</span><kbd aria-hidden="true">1</kbd>
      </button>
      <button type="button" className={styles.strong} disabled={pending} onClick={() => onRate(1)} aria-keyshortcuts="2">
        <kbd aria-hidden="true">2</kbd><span>{remember}</span><ArrowRight size={24} aria-hidden="true" />
      </button>
    </div>
  );
}

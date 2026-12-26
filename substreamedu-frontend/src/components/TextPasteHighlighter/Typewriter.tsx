import React, { CSSProperties, useEffect, useRef } from 'react';
import { useIntl } from 'react-intl';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { Level, LEVELS } from './text.logic';
import styles from './TextPaste.module.css';

export interface Notice {
  readonly text: string;
  readonly isError: boolean;
}

interface Props {
  topic: string;
  onTopic: (topic: string) => void;
  onLevel: (level: Level) => void;
  /** The level whose text is being printed now. */
  printing: Level | null;
  notice: Notice | null;
  /** There is a text on the paper, so the machine may go down and give it the window. */
  canLower: boolean;
  isLowered: boolean;
  onLower: (isLowered: boolean) => void;
}

const LEVEL_NAMES: Record<Level, { id: string; defaultMessage: string }> = {
  A1: { id: 'textPasteHighlighter.levelA1', defaultMessage: 'Beginner (A1)' },
  A2: { id: 'textPasteHighlighter.levelA2', defaultMessage: 'Elementary (A2)' },
  B1: { id: 'textPasteHighlighter.levelB1', defaultMessage: 'Intermediate (B1)' },
  B2: { id: 'textPasteHighlighter.levelB2', defaultMessage: 'Upper-Intermediate (B2)' },
  C1: { id: 'textPasteHighlighter.levelC1', defaultMessage: 'Advanced (C1)' },
};

/** A solid typewriter: every key is a level, a press prints a text of this level on the paper above it (Spec 211). */
export function Typewriter({ topic, onTopic, onLevel, printing, notice, canLower, isLowered, onLower }: Props) {
  const intl = useIntl();
  const lever = useRef<HTMLButtonElement>(null);
  const isToggled = useRef(false);
  useEffect(() => {
    if (!isToggled.current) return;
    isToggled.current = false;
    lever.current?.focus({ preventScroll: true });
  }, [isLowered]);
  const lower = (value: boolean) => {
    isToggled.current = true;
    onLower(value);
  };

  const status = printing ? intl.formatMessage({ id: 'textPasteHighlighter.generating', defaultMessage: 'Generating…' }) : notice?.text;
  return (
    <div className={styles.machine} data-lowered={isLowered} data-printing={Boolean(printing)}>
      <div className={styles.body}>
        <span className={styles.roller} />
        <span className={styles.lid} />
        <span className={styles.bodyEnd} />
        <div className={styles.front}>
          <div className={styles.line}>
            <p role={notice?.isError ? 'alert' : 'status'} data-error={Boolean(notice?.isError && !printing)}>{status}</p>
            {!status && !isLowered && <p>{intl.formatMessage({ id: 'paper.press', defaultMessage: 'Press a level, and a new text will be printed' })}</p>}
            {canLower && !printing && (isLowered ? (
              <button ref={lever} type="button" className={styles.lever} aria-expanded="false" onClick={() => lower(false)}>
                {intl.formatMessage({ id: 'paper.new', defaultMessage: 'Print a new text' })}
                <ChevronUp size={22} aria-hidden="true" />
              </button>
            ) : (
              <button ref={lever} type="button" className={styles.lever} aria-expanded="true" onClick={() => lower(true)}
                aria-label={intl.formatMessage({ id: 'paper.back', defaultMessage: 'Back to the text' })}>
                <ChevronDown size={26} aria-hidden="true" />
              </button>
            ))}
          </div>
          <input
            type="text"
            className={styles.topic}
            placeholder={intl.formatMessage({ id: 'textPasteHighlighter.topicPlaceholder', defaultMessage: 'Topic (optional)' })}
            aria-label={intl.formatMessage({ id: 'textPasteHighlighter.topicPlaceholder', defaultMessage: 'Topic (optional)' })}
            value={topic}
            onChange={event => onTopic(event.target.value)}
            readOnly={Boolean(printing)}
            autoComplete="off"
          />
        </div>
        <span className={styles.stepLid} />
        <span className={styles.stepEnd} />
        <span className={styles.stepFront} />
        <div className={styles.keys} role="group" aria-label={intl.formatMessage({ id: 'text.aiLevelLabel', defaultMessage: 'Generate text by CEFR level' })}>
          {LEVELS.map((level, index) => (
            <div key={level} className={styles.key} data-pressed={printing === level} style={{ '--i': index } as CSSProperties}>
              {/* The button stands still: a key that sinks from under the pointer would lose the press. */}
              <button type="button" className={styles.press} disabled={Boolean(printing)} onClick={() => onLevel(level)} aria-label={intl.formatMessage(LEVEL_NAMES[level])} />
              <span className={styles.cube} aria-hidden="true">
                <span className={styles.keyLid} />
                <span className={styles.keyEnd} />
                <span className={styles.keyFace}>{level}</span>
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

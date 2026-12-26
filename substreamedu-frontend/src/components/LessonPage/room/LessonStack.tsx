import React, { KeyboardEvent, useRef } from 'react';
import { Book } from './Book';
import { thickness } from './lessonRoom.logic';
import styles from './LessonRoom.module.css';

export interface Layer<T extends string> {
  readonly id: T;
  readonly name: string;
  readonly count: number;
  /** The answered part of it, from 0 to 1. */
  readonly fill: number;
}

interface Props<T extends string> {
  label: string;
  /** The tab that shows everything. */
  all: T;
  whole: string;
  layers: readonly Layer<T>[];
  value: T;
  onChange: (value: T) => void;
}

const STEPS: Readonly<Record<string, number>> = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 };

/** The lesson taken apart: every part is a layer of the pile and fills with color while it is being done (Spec 210). */
export function LessonStack<T extends string>({ label, all, whole, layers, value, onChange }: Props<T>) {
  const list = useRef<HTMLDivElement>(null);
  const ids = [all, ...layers.map(({ id }) => id)];
  const press = (event: KeyboardEvent) => {
    const last = ids.length - 1;
    const now = ids.indexOf(value);
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? last : STEPS[event.key] ? (now + STEPS[event.key] + ids.length) % ids.length : -1;
    if (next < 0) return;
    event.preventDefault();
    // Only the focus moves: the chosen part would scroll the page away from the pile.
    const tabs = list.current?.querySelectorAll<HTMLElement>('[role="tab"]');
    const focused = Array.from(tabs ?? []).indexOf(document.activeElement as HTMLElement);
    const target = STEPS[event.key] && focused >= 0 ? (focused + STEPS[event.key] + ids.length) % ids.length : next;
    tabs?.[target]?.focus();
  };
  const tab = (id: T) => ({ role: 'tab', 'aria-selected': value === id, tabIndex: value === id ? 0 : -1, onClick: () => onChange(id) });
  return (
    <div ref={list} role="tablist" aria-label={label} aria-orientation="vertical" className={styles.stack} onKeyDown={press}>
      <div className={styles.pile} role="presentation">
        {layers.map(({ id, name, count, fill }, index) => (
          <Book key={id} index={index} title={name} note={count} thick={thickness(count, 5)} fill={fill} out={value === id}
            press={{ ...tab(id), 'aria-label': `${name} (${count})` }} />
        ))}
      </div>
      <button type="button" className={styles.whole} {...tab(all)}>{whole}</button>
    </div>
  );
}

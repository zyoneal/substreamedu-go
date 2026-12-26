import React, { useRef } from 'react';
import { X } from 'lucide-react';
import { useTeacherCopy } from '../../locales/teacher';
import base from './GroupsPage.module.css';
import styles from './DueField.module.css';

interface Props {
  id: string;
  type: 'date' | 'datetime-local';
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}

/** Safari writes the current date into an empty field as if it were chosen, so an empty one says in words that there is no deadline. */
export function DueField({ id, type, value, onChange, disabled }: Props) {
  const t = useTeacherCopy();
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className={`${base.field} ${styles.due}`} data-empty={!value}>
      <input ref={input} id={id} type={type} disabled={disabled} value={value} aria-describedby={value ? undefined : `${id}-none`}
        onChange={event => onChange(event.target.value)} />
      {value
        ? <button type="button" className={styles.clear} disabled={disabled} aria-label={t.noDeadline} data-tip={t.noDeadline}
          onClick={() => { onChange(''); input.current?.focus(); }}><X size={20} aria-hidden="true" /></button>
        : <span id={`${id}-none`} className={styles.none}>{t.noDeadline}</span>}
    </div>
  );
}

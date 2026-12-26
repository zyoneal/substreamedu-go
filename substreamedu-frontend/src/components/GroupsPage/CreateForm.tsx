import React, { FormEvent, useEffect, useRef } from 'react';
import { useIntl } from 'react-intl';
import { ArrowRight } from 'lucide-react';
import { CEFR_LEVELS } from './classes.logic';
import styles from './GroupsPage.module.css';

export interface NewClass {
  readonly name: string;
  readonly level: string;
  readonly description: string;
}

interface Props {
  value: NewClass;
  onChange: (value: NewClass) => void;
  onSubmit: () => void;
  onCancel: () => void;
  creating: boolean;
  error: string | null;
}

/** The class is written on its bench while the form is filled in. */
export function CreateForm({ value, onChange, onSubmit, onCancel, creating, error }: Props) {
  const intl = useIntl();
  const name = useRef<HTMLInputElement>(null);
  useEffect(() => { name.current?.focus(); }, []);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (creating) return;
    if (!value.name.trim()) name.current?.focus();
    onSubmit();
  };
  return (
    <form
      className={styles.create}
      aria-labelledby="groups-title"
      onSubmit={submit}
      noValidate
      onKeyDown={event => { if (event.key === 'Escape' && !creating && !event.nativeEvent.isComposing) onCancel(); }}
    >
      <label htmlFor="group-name">{intl.formatMessage({ id: 'groups.name', defaultMessage: 'Group name' })}</label>
      <div className={styles.field} data-invalid={Boolean(error)}>
        <input id="group-name" ref={name} type="text" value={value.name} maxLength={120} autoComplete="off" readOnly={creating}
          aria-invalid={Boolean(error)} aria-describedby={error ? 'create-error' : undefined}
          onChange={event => onChange({ ...value, name: event.target.value })} />
      </div>
      {error && <p id="create-error" role="alert" className={styles.alert}>{error}</p>}

      <fieldset className={styles.levels} disabled={creating}>
        <legend>{intl.formatMessage({ id: 'groups.level', defaultMessage: 'Target CEFR level' })}</legend>
        {CEFR_LEVELS.map(level => (
          <label key={level}>
            <input type="radio" name="group-level" value={level} checked={value.level === level} onChange={() => onChange({ ...value, level })} />
            <span>{level}</span>
          </label>
        ))}
      </fieldset>

      <label htmlFor="group-desc">{intl.formatMessage({ id: 'groups.description', defaultMessage: 'Description (optional)' })}</label>
      <div className={styles.field}>
        <textarea id="group-desc" rows={2} value={value.description} maxLength={500} readOnly={creating}
          onChange={event => onChange({ ...value, description: event.target.value })} />
      </div>

      <div className={styles.actions}>
        <button type="submit" className={styles.boxButton} disabled={creating}>
          {creating ? intl.formatMessage({ id: 'groups.creating', defaultMessage: 'Creating...' }) : intl.formatMessage({ id: 'groups.create', defaultMessage: 'Create group' })}
          <ArrowRight size={24} aria-hidden="true" />
        </button>
        <button type="button" className={styles.textButton} onClick={onCancel} disabled={creating}>
          {intl.formatMessage({ id: 'common.cancel', defaultMessage: 'Cancel' })}
        </button>
      </div>
    </form>
  );
}

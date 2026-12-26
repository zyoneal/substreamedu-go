import React, { FormEvent, useRef } from 'react';
import { useIntl } from 'react-intl';
import { ArrowRight } from 'lucide-react';
import styles from './GroupsPage.module.css';

interface Props {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  joining: boolean;
  error: string | null;
  /** What the teacher will see: said to everybody who is not a teacher. */
  privacy: boolean;
}

export function JoinField({ value, onChange, onSubmit, joining, error, privacy }: Props) {
  const intl = useIntl();
  const input = useRef<HTMLInputElement>(null);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (joining) return;
    if (!value.trim()) input.current?.focus();
    onSubmit();
  };
  return (
    <form onSubmit={submit} noValidate>
      <div className={styles.field} data-invalid={Boolean(error)}>
        <input
          ref={input}
          type="text"
          value={value}
          onChange={event => onChange(event.target.value)}
          readOnly={joining}
          aria-label={intl.formatMessage({ id: 'groups.codeLabel', defaultMessage: 'Class invite code' })}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? 'join-error' : privacy ? 'join-privacy' : undefined}
          placeholder={intl.formatMessage({ id: 'class.code', defaultMessage: 'Code from the teacher' })}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck="false"
          enterKeyHint="go"
        />
        <button type="submit" className={styles.submit} disabled={joining}
          aria-label={joining ? intl.formatMessage({ id: 'groups.joining', defaultMessage: 'Joining...' }) : intl.formatMessage({ id: 'groups.join', defaultMessage: 'Join group' })}>
          <ArrowRight size={26} aria-hidden="true" />
        </button>
      </div>
      {error && <p id="join-error" role="alert" className={styles.alert}>{error}</p>}
      {privacy && !error && (
        <p id="join-privacy" className={styles.privacy}>
          {intl.formatMessage({ id: 'groups.privacy', defaultMessage: 'By joining a group, your teacher will see your vocabulary count, review activity, and lesson progress. You can leave at any time.' })}
        </p>
      )}
    </form>
  );
}

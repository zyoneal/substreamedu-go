import React, { FormEvent, useRef } from 'react';
import { useIntl } from 'react-intl';
import { ArrowRight, X } from 'lucide-react';
import styles from './Songs.module.css';

interface Props {
  value: string;
  onChange: (value: string) => void;
  onSearch: (query: string) => void;
  searching: boolean;
}

export function SongSearch({ value, onChange, onSearch, searching }: Props) {
  const intl = useIntl();
  const input = useRef<HTMLInputElement>(null);
  const label = intl.formatMessage({ id: 'songs.searchPlaceholder', defaultMessage: 'Search for any song…' });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (searching) return;
    if (value.trim()) onSearch(value.trim());
    else input.current?.focus();
  };

  return (
    <form className={styles.field} role="search" onSubmit={submit}>
      <input
        ref={input}
        type="text"
        inputMode="search"
        enterKeyHint="search"
        aria-label={label}
        placeholder={label}
        value={value}
        onChange={event => onChange(event.target.value)}
        autoComplete="off"
        spellCheck="false"
      />
      {value && (
        <button type="button" className={styles.clear} onClick={() => { onChange(''); input.current?.focus(); }}
          aria-label={intl.formatMessage({ id: 'common.clearSearch', defaultMessage: 'Clear search query' })}>
          <X size={22} aria-hidden="true" />
        </button>
      )}
      <button type="submit" className={styles.submit} disabled={!value.trim() || searching}
        aria-label={intl.formatMessage({ id: 'songs.searchButton', defaultMessage: 'Search' })}>
        <ArrowRight size={26} aria-hidden="true" />
      </button>
    </form>
  );
}

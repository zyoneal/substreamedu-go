import React, { useRef, useState } from 'react';
import { useIntl } from 'react-intl';
import { AlertCircle, ArrowRight, Clipboard, X } from 'lucide-react';
import styles from '../hall/VideoHall.module.css';

interface Props {
  id: string;
  label: string;
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
  pasteLabel: string;
  error?: string;
  submitLabel?: string;
  hint?: string;
}

/** A clipboard prompt may still be open when the user starts typing or changes source. */
export function VideoLinkField({ id, label, placeholder, value, onChange, pasteLabel, error, submitLabel, hint }: Props) {
  const intl = useIntl();
  const input = useRef<HTMLInputElement>(null);
  const [reading, setReading] = useState(false);
  const [manual, setManual] = useState(false);
  const change = (text: string) => {
    setManual(false);
    onChange(text);
  };
  const paste = async () => {
    const field = input.current;
    if (!field || reading) return;
    field.focus();
    setReading(true);
    let text = '';
    try {
      text = (await navigator.clipboard.readText()).trim();
    } catch {
      // A browser may deny clipboard reads or only support a native paste.
    }
    setReading(false);
    if (field !== input.current || field.value) return;
    if (text) change(text);
    else setManual(true);
  };
  const help = manual ? intl.formatMessage({ id: 'hall.manual', defaultMessage: 'Paste the link manually into the field.' }) : hint;
  return <>
    <div className={styles.field} data-invalid={!!error}>
      <input ref={input} id={id} type="url" inputMode="url" autoComplete="off" spellCheck={false}
        aria-label={label} placeholder={placeholder} aria-invalid={!!error}
        aria-describedby={error || help ? id + '-help' : undefined}
        value={value} onChange={event => change(event.target.value)} />
      {value ? (
        <button type="button" className={styles.fieldButton} onClick={() => { change(''); input.current?.focus(); }}
          aria-label={intl.formatMessage({ id: 'common.clearInput', defaultMessage: 'Clear input' })}>
          <X size={21} aria-hidden="true" />
        </button>
      ) : (
        <button type="button" className={styles.fieldButton} aria-label={pasteLabel} onClick={paste}
          disabled={reading} aria-busy={reading}>
          <Clipboard size={19} aria-hidden="true" />
          <span>{intl.formatMessage({ id: 'hall.paste', defaultMessage: 'Paste' })}</span>
        </button>
      )}
      {submitLabel && !!value.trim() && !error && (
        <button type="submit" className={styles.submit} aria-label={submitLabel}>
          <ArrowRight size={26} aria-hidden="true" />
        </button>
      )}
    </div>
    {error ? (
      <p id={id + '-help'} className={styles.alert} role="alert"><AlertCircle size={20} aria-hidden="true" />{error}</p>
    ) : help && <p id={id + '-help'} className={styles.hint} role={manual ? 'status' : undefined}>{help}</p>}
  </>;
}

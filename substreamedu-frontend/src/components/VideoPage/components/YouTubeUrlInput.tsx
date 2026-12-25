import React, { FormEvent, useRef } from 'react';
import { useIntl } from 'react-intl';
import { ArrowRight, Clipboard, X } from 'lucide-react';
import { translateKnown } from '../../../locales/knownMessages';
import { YouTubeValidationResult } from '../../../utils/youtubeValidation';
import styles from '../hall/VideoHall.module.css';

interface YouTubeUrlInputProps {
    value: string;
    onChange: (value: string) => void;
    onSubmit: () => void;
    validation: YouTubeValidationResult | null;
}

export const YouTubeUrlInput: React.FC<YouTubeUrlInputProps> = ({ value, onChange, onSubmit, validation }) => {
    const intl = useIntl();
    const input = useRef<HTMLInputElement>(null);
    const ready = Boolean(value.trim()) && validation?.isValid !== false;

    const submit = (event: FormEvent) => {
        event.preventDefault();
        if (ready) onSubmit();
        else input.current?.focus();
    };

    const paste = async () => {
        input.current?.focus();
        try {
            const text = (await navigator.clipboard.readText()).trim();
            if (text) onChange(text);
        } catch {
            // Without access to the clipboard the focused field is ready for a manual paste.
        }
    };

    const clear = () => {
        onChange('');
        input.current?.focus();
    };

    return (
        <form className={styles.form} onSubmit={submit} noValidate>
            <div className={styles.field} data-invalid={Boolean(validation?.error)}>
                <input
                    ref={input}
                    type="url"
                    inputMode="url"
                    aria-label={intl.formatMessage({ id: 'video.urlLabel', defaultMessage: 'YouTube video URL' })}
                    aria-invalid={Boolean(validation?.error)}
                    aria-describedby={validation?.error ? 'youtube-url-error' : undefined}
                    value={value}
                    onChange={event => onChange(event.target.value)}
                    placeholder={intl.formatMessage({ id: 'hall.linkPlaceholder', defaultMessage: 'YouTube link' })}
                    autoComplete="off"
                    spellCheck="false"
                />
                {value ? (
                    <button type="button" className={styles.fieldButton} onClick={clear}
                        aria-label={intl.formatMessage({ id: 'common.clearInput', defaultMessage: 'Clear input' })}>
                        <X size={22} aria-hidden="true" />
                    </button>
                ) : (
                    <button type="button" className={styles.fieldButton} onClick={paste}
                        aria-label={intl.formatMessage({ id: 'video.pasteUrl', defaultMessage: 'Paste YouTube URL from clipboard' })}>
                        <Clipboard size={22} aria-hidden="true" />
                    </button>
                )}
                <button type="submit" className={styles.submit} disabled={!ready}
                    aria-label={intl.formatMessage({ id: 'videoPage.watch', defaultMessage: 'Watch' })}>
                    <ArrowRight size={26} aria-hidden="true" />
                </button>
            </div>
            {validation?.error
                ? <p id="youtube-url-error" className={styles.alert} role="alert">{translateKnown(intl, validation.error)}</p>
                : <p className={styles.hint}>{intl.formatMessage({
                    id: 'hall.linkHint',
                    defaultMessage: 'Paste a link and the subtitles will load by themselves. They are most accurate when the author has added English ones.',
                })}</p>}
        </form>
    );
};

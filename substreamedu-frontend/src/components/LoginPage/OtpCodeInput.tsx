import React, { useEffect, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import styles from './css/OtpCodeInput.module.css';

export const CODE_LENGTH = 6;
const digitsOf = (text: string) => text.replace(/\D/g, '').slice(0, CODE_LENGTH);

export interface OtpCodeInputProps {
    value: string;
    onChange: (value: string) => void;
    onSubmit?: () => void;
    isVerifying: boolean;
    isVerified: boolean;
    isSending?: boolean;
    hasError: boolean;
    verifiedLabel?: string;
    ariaLabel?: string;
    ariaDescribedBy?: string;
}

export const OtpCodeInput: React.FC<OtpCodeInputProps> = ({
    value, onChange, onSubmit, isVerifying, isVerified, isSending, hasError,
    verifiedLabel = 'Verified', ariaLabel = 'Confirmation code', ariaDescribedBy,
}) => {
    const input = useRef<HTMLInputElement>(null);
    const digits = digitsOf(value);
    const locked = Boolean(isSending || isVerifying || isVerified);
    const [cursor, setCursor] = useState(0);

    useEffect(() => {
        if (!locked) input.current?.focus();
    }, [locked]);

    return (
        <div className={styles.code} data-merged={isVerifying || isVerified} data-verified={isVerified}>
            {Array.from({ length: CODE_LENGTH }, (_, index) => (
                <span key={index} className={styles.box} aria-hidden="true"
                    data-active={index === Math.min(cursor, digits.length, CODE_LENGTH - 1)}>
                    {digits[index] && <span key={digits[index]}>{digits[index]}</span>}
                </span>
            ))}
            <input
                ref={input}
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                autoComplete="one-time-code"
                maxLength={CODE_LENGTH}
                value={digits}
                disabled={locked}
                aria-invalid={hasError}
                aria-label={ariaLabel}
                aria-describedby={ariaDescribedBy}
                className={styles.input}
                onSelect={event => setCursor(event.currentTarget.selectionStart ?? digits.length)}
                onChange={event => {
                    const next = digitsOf(event.currentTarget.value);
                    setCursor(event.currentTarget.selectionStart ?? next.length);
                    onChange(next);
                }}
                onPaste={event => {
                    // Native maxlength truncates a formatted code before onChange can remove spaces.
                    const pasted = digitsOf(event.clipboardData.getData('text'));
                    if (pasted.length !== CODE_LENGTH) return;
                    event.preventDefault();
                    if (!locked) onChange(pasted);
                }}
                onKeyDown={event => {
                    if (event.key === 'Enter' && !locked && digits.length === CODE_LENGTH && onSubmit) {
                        event.preventDefault();
                        onSubmit();
                    }
                }}
            />
            <div role="status" className={isVerified ? styles.confirmed : 'sr-only'}>
                {isVerified && <><Check size={28} aria-hidden="true" />{verifiedLabel}</>}
            </div>
        </div>
    );
};

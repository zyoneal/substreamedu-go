import React, { FormEvent, useEffect, useRef, useState } from 'react';
import { useIntl } from 'react-intl';
import { ArrowRight } from 'lucide-react';
import { UserDto } from '../../interfaces/response/UserDto';
import { UpdateProfileDto } from '../../interfaces/request/UpdateUserDto';
import { translateKnown } from '../../locales/knownMessages';
import base from '../GroupsPage/GroupsPage.module.css';
import { MAX_DISPLAY_NAME_LENGTH, processAvatarFile, validateDisplayNameInput } from './avatarUtils';
import styles from './ProfilePage.module.css';

export interface ProfileDraft {
    readonly name: string;
    readonly photo: string;
}

export const draftOf = (user: UserDto): ProfileDraft => ({ name: user.displayName || '', photo: user.avatarUrl || '' });

interface Props {
    user: UserDto;
    /** What the bench shows while the form is filled in. */
    draft: ProfileDraft;
    onChange: (draft: ProfileDraft) => void;
    onSave: (payload: UpdateProfileDto) => Promise<void>;
    onClose: () => void;
}

/** The name is written on the bench and the photo is the face of the figure at once: no window over them (Spec 208). */
export function EditProfile({ user, draft, onChange, onSave, onClose }: Props) {
    const intl = useIntl();
    const nameInput = useRef<HTMLInputElement>(null);
    const fileInput = useRef<HTMLInputElement>(null);
    const [processing, setProcessing] = useState(false);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);
    /** Closed while a photo is still being prepared: it must not open the form again. */
    const closed = useRef(false);
    useEffect(() => {
        closed.current = false;
        nameInput.current?.focus();
        return () => { closed.current = true; };
    }, []);

    // A photo takes a moment to prepare, and the name can be typed meanwhile.
    const latest = useRef(draft);
    latest.current = draft;

    const name = draft.name.trim();
    const nameChanged = name !== (user.displayName || '').trim();
    const photoChanged = draft.photo !== (user.avatarUrl || '');
    const busy = saving || processing;

    const choosePhoto = async (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (!file) return;
        setError(null);
        setProcessing(true);
        try {
            const photo = await processAvatarFile(file);
            if (!closed.current) onChange({ ...latest.current, photo });
        } catch (err: unknown) {
            setError(err instanceof Error ? err.message : 'Failed to process selected image.');
        } finally {
            setProcessing(false);
        }
    };

    const submit = async (event: FormEvent) => {
        event.preventDefault();
        if (busy || !(nameChanged || photoChanged)) return;
        const invalid = validateDisplayNameInput(draft.name);
        if (invalid) {
            setError(invalid);
            return;
        }
        setSaving(true);
        setError(null);
        try {
            await onSave({ ...(nameChanged && { displayName: name }), ...(photoChanged && { avatarUrl: draft.photo }) });
            onClose();
        } catch (err: unknown) {
            setError((err as { response?: { data?: { message?: string } } })?.response?.data?.message || 'Could not update profile. Please try again.');
            setSaving(false);
        }
    };

    return (
        <form className={base.create} onSubmit={submit} noValidate aria-labelledby="account-title"
            onKeyDown={event => { if (event.key === 'Escape' && !busy && !event.nativeEvent.isComposing) onClose(); }}>
            <label htmlFor="profile-display-name">{intl.formatMessage({ id: 'profile.displayName', defaultMessage: 'Display name' })}</label>
            <div className={base.field} data-invalid={Boolean(error)}>
                <input data-private id="profile-display-name" ref={nameInput} type="text" value={draft.name} maxLength={MAX_DISPLAY_NAME_LENGTH}
                    autoComplete="name" readOnly={saving} placeholder={user.email}
                    aria-invalid={Boolean(error)} aria-describedby={error ? 'profile-error' : 'profile-name-hint'}
                    onChange={event => { onChange({ ...draft, name: event.target.value }); setError(null); }} />
            </div>
            {error
                ? <p id="profile-error" role="alert" className={base.alert}>{translateKnown(intl, error)}</p>
                : <p id="profile-name-hint" className={base.privacy}>{intl.formatMessage({ id: 'profile.nameHint', defaultMessage: 'Leave blank to display your email address.' })}</p>}

            <div className={`${base.actions} ${styles.photoLine}`}>
                <button type="button" className={base.textButton} disabled={busy} onClick={() => fileInput.current?.click()}>
                    {processing
                        ? intl.formatMessage({ id: 'profile.processing', defaultMessage: 'Processing...' })
                        : intl.formatMessage({ id: 'profile.uploadPhoto', defaultMessage: 'Upload photo' })}
                </button>
                {draft.photo && (
                    <button type="button" className={base.textButton} disabled={busy} onClick={() => onChange({ ...draft, photo: '' })}>
                        {intl.formatMessage({ id: 'profile.removePhoto', defaultMessage: 'Remove' })}
                    </button>
                )}
                <input ref={fileInput} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={choosePhoto}
                    aria-label={intl.formatMessage({ id: 'profile.photoFile', defaultMessage: 'Profile photo file' })} />
            </div>
            <p className={base.privacy}>{intl.formatMessage({ id: 'profile.photoHint', defaultMessage: 'PNG, JPEG, or WebP up to 5 MB. Cropped to a square.' })}</p>

            <div className={base.actions}>
                <button type="submit" className={base.boxButton} disabled={busy || !(nameChanged || photoChanged)}>
                    {saving ? intl.formatMessage({ id: 'profile.saving', defaultMessage: 'Saving...' }) : intl.formatMessage({ id: 'profile.save', defaultMessage: 'Save changes' })}
                    <ArrowRight size={24} aria-hidden="true" />
                </button>
                <button type="button" className={base.textButton} onClick={onClose} disabled={saving}>
                    {intl.formatMessage({ id: 'common.cancel', defaultMessage: 'Cancel' })}
                </button>
            </div>
        </form>
    );
}

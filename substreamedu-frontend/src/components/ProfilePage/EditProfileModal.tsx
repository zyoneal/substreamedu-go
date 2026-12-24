import React, { useEffect, useRef, useState } from 'react';
import { useIntl } from 'react-intl';
import { Camera, Trash2, Upload } from 'lucide-react';
import { UserDto } from '../../interfaces/response/UserDto';
import { UpdateProfileDto } from '../../interfaces/request/UpdateUserDto';
import { Button, Input, Modal } from '../ui';
import {
    MAX_DISPLAY_NAME_LENGTH,
    getProfileInitial,
    processAvatarFile,
    validateDisplayNameInput,
} from './avatarUtils';
import { translateKnown } from '../../locales/knownMessages';
import styles from './ProfilePage.module.css';

export interface EditProfileModalProps {
    isOpen: boolean;
    user: UserDto;
    onClose: () => void;
    onSave: (payload: UpdateProfileDto) => Promise<void>;
}

const EditProfileModal: React.FC<EditProfileModalProps> = ({
    isOpen,
    user,
    onClose,
    onSave,
}) => {
    const intl = useIntl();
    const fileInputRef = useRef<HTMLInputElement | null>(null);
    const [displayName, setDisplayName] = useState<string>(user.displayName || '');
    const [avatarUrl, setAvatarUrl] = useState<string>(user.avatarUrl || '');
    const [avatarBroken, setAvatarBroken] = useState<boolean>(false);
    const [processingImage, setProcessingImage] = useState<boolean>(false);
    const [saving, setSaving] = useState<boolean>(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        if (isOpen) {
            setDisplayName(user.displayName || '');
            setAvatarUrl(user.avatarUrl || '');
            setAvatarBroken(false);
            setProcessingImage(false);
            setSaving(false);
            setError(null);
        }
    }, [isOpen, user.displayName, user.avatarUrl]);

    const initialName = (user.displayName || '').trim();
    const initialAvatar = (user.avatarUrl || '').trim();
    const trimmedName = displayName.trim();
    const trimmedAvatar = avatarUrl.trim();

    const nameChanged = trimmedName !== initialName;
    const avatarChanged = trimmedAvatar !== initialAvatar;
    const hasChanges = nameChanged || avatarChanged;

    const handleChoosePhoto = () => {
        if (saving || processingImage) return;
        fileInputRef.current?.click();
    };

    const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;

        setError(null);
        setProcessingImage(true);
        try {
            const processed = await processAvatarFile(file);
            setAvatarUrl(processed);
            setAvatarBroken(false);
        } catch (err: unknown) {
            const msg = err instanceof Error ? err.message : 'Failed to process selected image.';
            setError(msg);
        } finally {
            setProcessingImage(false);
        }
    };

    const handleRemovePhoto = () => {
        if (saving || processingImage) return;
        setAvatarUrl('');
        setAvatarBroken(false);
        setError(null);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (saving || processingImage || !hasChanges) return;

        const nameError = validateDisplayNameInput(displayName);
        if (nameError) {
            setError(nameError);
            return;
        }

        const payload: UpdateProfileDto = {};
        if (nameChanged) {
            payload.displayName = trimmedName;
        }
        if (avatarChanged) {
            payload.avatarUrl = trimmedAvatar;
        }

        setSaving(true);
        setError(null);
        try {
            await onSave(payload);
            onClose();
        } catch (err: unknown) {
            const apiErr = err as { response?: { data?: { message?: string } }; message?: string };
            setError(apiErr?.response?.data?.message || apiErr?.message || 'Could not update profile. Please try again.');
        } finally {
            setSaving(false);
        }
    };

    const showImage = Boolean(avatarUrl) && !avatarBroken;

    return (
        <Modal
            isOpen={isOpen}
            onClose={saving ? () => {} : onClose}
            size="sm"
            ariaLabel={intl.formatMessage({ id: 'profile.edit', defaultMessage: 'Edit profile' })}
        >
            <Modal.Header onClose={saving ? undefined : onClose}>
                {intl.formatMessage({ id: 'profile.edit', defaultMessage: 'Edit profile' })}
            </Modal.Header>
            <form onSubmit={handleSubmit} noValidate>
                <Modal.Body className={styles.editModalBody}>
                    <div className={styles.editAvatarSection}>
                        <button
                            type="button"
                            className={styles.editAvatarPreview}
                            onClick={handleChoosePhoto}
                            disabled={saving || processingImage}
                            aria-label={intl.formatMessage({ id: 'profile.uploadPhotoLabel', defaultMessage: 'Upload profile photo' })}
                        >
                            {showImage ? (
                                <img
                                    src={avatarUrl}
                                    alt=""
                                    className={styles.avatarImage}
                                    onError={() => setAvatarBroken(true)}
                                />
                            ) : (
                                <span aria-hidden="true">
                                    {getProfileInitial(displayName, user.email)}
                                </span>
                            )}
                            <span className={styles.editAvatarOverlay} aria-hidden="true">
                                <Camera size={16} strokeWidth={1.75} />
                            </span>
                        </button>

                        <div className={styles.editAvatarControls}>
                            <div className={styles.editAvatarButtons}>
                                <Button
                                    type="button"
                                    variant="secondary"
                                    size="sm"
                                    onClick={handleChoosePhoto}
                                    disabled={saving || processingImage}
                                >
                                    <Upload size={14} strokeWidth={1.75} aria-hidden="true" />
                                    {processingImage ? intl.formatMessage({ id: 'profile.processing', defaultMessage: 'Processing...' }) : intl.formatMessage({ id: 'profile.uploadPhoto', defaultMessage: 'Upload photo' })}
                                </Button>
                                {avatarUrl && (
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="sm"
                                        onClick={handleRemovePhoto}
                                        disabled={saving || processingImage}
                                    >
                                        <Trash2 size={14} strokeWidth={1.75} aria-hidden="true" />
                                        {intl.formatMessage({ id: 'profile.removePhoto', defaultMessage: 'Remove' })}
                                    </Button>
                                )}
                            </div>
                            <p className={styles.editFieldHint}>
                                {intl.formatMessage({ id: 'profile.photoHint', defaultMessage: 'PNG, JPEG, or WebP up to 5 MB. Cropped to a square.' })}
                            </p>
                        </div>

                        <input
                            ref={fileInputRef}
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            className={styles.visuallyHidden}
                            onChange={handleFileChange}
                            aria-label={intl.formatMessage({ id: 'profile.photoFile', defaultMessage: 'Profile photo file' })}
                        />
                    </div>

                    <div className={styles.editField}>
                        <div className={styles.editFieldLabelRow}>
                            <label htmlFor="profile-display-name" className={styles.editFieldLabel}>
                                {intl.formatMessage({ id: 'profile.displayName', defaultMessage: 'Display name' })}
                            </label>
                            <span className={styles.editCharCount}>
                                {Array.from(trimmedName).length}/{MAX_DISPLAY_NAME_LENGTH}
                            </span>
                        </div>
                        <Input
                            id="profile-display-name"
                            value={displayName}
                            onChange={(e) => {
                                setDisplayName(e.target.value);
                                if (error) setError(null);
                            }}
                            placeholder={intl.formatMessage({ id: 'profile.namePlaceholder', defaultMessage: 'Your name' })}
                            maxLength={MAX_DISPLAY_NAME_LENGTH}
                            disabled={saving}
                            autoComplete="name"
                        />
                        <p className={styles.editFieldHint}>
                            {intl.formatMessage({ id: 'profile.nameHint', defaultMessage: 'Leave blank to display your email address.' })}
                        </p>
                    </div>

                    {error && (
                        <p role="alert" className={styles.feedbackError}>
                            {translateKnown(intl, error)}
                        </p>
                    )}
                </Modal.Body>
                <Modal.Footer>
                    <Button
                        type="button"
                        variant="ghost"
                        onClick={onClose}
                        disabled={saving}
                    >
                        {intl.formatMessage({ id: 'common.cancel', defaultMessage: 'Cancel' })}
                    </Button>
                    <Button
                        type="submit"
                        variant="primary"
                        disabled={!hasChanges || saving || processingImage}
                    >
                        {saving ? intl.formatMessage({ id: 'profile.saving', defaultMessage: 'Saving...' }) : intl.formatMessage({ id: 'profile.save', defaultMessage: 'Save changes' })}
                    </Button>
                </Modal.Footer>
            </form>
        </Modal>
    );
};

export default EditProfileModal;
